-- Make dispute deadlines explicit, editable and enforced against delivery dates.
begin;

-- Migrate the legacy policy without losing the existing delivered-order window,
-- fallback deadline or refund-processing target.
update public.store_settings
set setting_value = jsonb_build_object(
  'enabled', coalesce((setting_value->>'enabled')::boolean, true),
  'delivered_order_deadline_days', coalesce(
    nullif(setting_value->>'delivered_order_deadline_days','')::integer,
    nullif(setting_value->>'submission_window_days','')::integer,
    30
  ),
  'non_delivery_grace_days', coalesce(
    nullif(setting_value->>'non_delivery_grace_days','')::integer,
    3
  ),
  'non_delivery_fallback_days', coalesce(
    nullif(setting_value->>'non_delivery_fallback_days','')::integer,
    nullif(setting_value->>'non_delivery_deadline_days','')::integer,
    45
  ),
  'refund_processing_days', coalesce(
    nullif(setting_value->>'refund_processing_days','')::integer,
    7
  )
)
where setting_key = 'dispute_policy';

create or replace function public.admin_update_shopco_dispute_policy(p_policy jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $body$
declare
  normalized jsonb;
begin
  if not (public.admin_has_permission('disputes.manage') or public.admin_has_permission('settings.manage')) then
    raise exception 'Dispute policy management permission required.' using errcode='42501';
  end if;
  if jsonb_typeof(p_policy) is distinct from 'object' then
    raise exception 'Dispute policy must be a JSON object.';
  end if;
  if jsonb_typeof(p_policy->'enabled') is distinct from 'boolean' then
    raise exception 'Dispute submissions must have an enabled or disabled setting.';
  end if;
  if coalesce((p_policy->>'delivered_order_deadline_days')::integer, 0) not between 1 and 180 then
    raise exception 'Delivered-order dispute window must be between 1 and 180 days.';
  end if;
  if coalesce((p_policy->>'non_delivery_grace_days')::integer, 0) not between 1 and 180 then
    raise exception 'Non-delivery grace period must be between 1 and 180 days.';
  end if;
  if coalesce((p_policy->>'non_delivery_fallback_days')::integer, 0) not between 1 and 180 then
    raise exception 'Fallback non-delivery deadline must be between 1 and 180 days.';
  end if;
  if coalesce((p_policy->>'refund_processing_days')::integer, 0) not between 1 and 30 then
    raise exception 'Refund processing target must be between 1 and 30 days.';
  end if;

  normalized := jsonb_build_object(
    'enabled', (p_policy->>'enabled')::boolean,
    'delivered_order_deadline_days', (p_policy->>'delivered_order_deadline_days')::integer,
    'non_delivery_grace_days', (p_policy->>'non_delivery_grace_days')::integer,
    'non_delivery_fallback_days', (p_policy->>'non_delivery_fallback_days')::integer,
    'refund_processing_days', (p_policy->>'refund_processing_days')::integer
  );

  update public.store_settings
  set setting_value = normalized
  where setting_key = 'dispute_policy';

  if not found then
    insert into public.store_settings(setting_key, setting_value, description)
    values ('dispute_policy', normalized, 'Customer dispute submission policy');
  end if;

  return normalized;
end;
$body$;

revoke all on function public.admin_update_shopco_dispute_policy(jsonb) from public, anon;
grant execute on function public.admin_update_shopco_dispute_policy(jsonb) to authenticated;

-- Enforce the same policy at the database boundary, so a modified browser
-- request cannot bypass the deadlines.
create or replace function public.validate_customer_dispute_ownership()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  owner_id uuid;
  placed_at timestamptz;
  delivered_at_value timestamptz;
  expected_delivery_value timestamptz;
  policy jsonb;
  order_status text;
  delivered_window integer;
  non_delivery_grace integer;
  non_delivery_fallback integer;
begin
  if auth.uid() is null or new.user_id <> auth.uid() then
    raise exception 'You can only open a dispute for your own order.' using errcode='42501';
  end if;

  select o.user_id, o.created_at, o.status::text
    into owner_id, placed_at, order_status
  from public.orders o
  where o.id = new.order_id and o.user_id = auth.uid()
  for update;

  if owner_id is null then
    raise exception 'The selected order does not belong to your account.';
  end if;
  if order_status in ('pending_payment', 'cancelled') then
    raise exception 'Disputes can only be opened for an active or completed paid order.';
  end if;

  select max(s.delivered_at), max(s.estimated_delivery_at)
    into delivered_at_value, expected_delivery_value
  from public.shipments s
  where s.order_id = new.order_id;

  if delivered_at_value is null and order_status = 'delivered' then
    select updated_at into delivered_at_value
    from public.orders where id = new.order_id;
  end if;

  if new.order_item_id is not null and not exists (
    select 1 from public.order_items oi
    where oi.id = new.order_item_id and oi.order_id = new.order_id
  ) then
    raise exception 'The selected product does not belong to this order.';
  end if;

  select setting_value into policy
  from public.store_settings
  where setting_key = 'dispute_policy';

  if coalesce((policy->>'enabled')::boolean, true) = false then
    raise exception 'Dispute submissions are temporarily disabled.';
  end if;

  delivered_window := coalesce(
    nullif(policy->>'delivered_order_deadline_days','')::integer,
    nullif(policy->>'submission_window_days','')::integer,
    30
  );
  non_delivery_grace := coalesce(
    nullif(policy->>'non_delivery_grace_days','')::integer,
    3
  );
  non_delivery_fallback := coalesce(
    nullif(policy->>'non_delivery_fallback_days','')::integer,
    nullif(policy->>'non_delivery_deadline_days','')::integer,
    45
  );

  if delivered_at_value is not null then
    if now() > delivered_at_value + make_interval(days => delivered_window) then
      raise exception 'The dispute submission deadline for this delivered order has passed.';
    end if;
  elsif expected_delivery_value is not null then
    if now() > expected_delivery_value + make_interval(days => non_delivery_grace) then
      raise exception 'The non-delivery claim grace period has expired.';
    end if;
  elsif now() > placed_at + make_interval(days => non_delivery_fallback) then
    raise exception 'The non-delivery claim deadline has passed because no delivery estimate is recorded.';
  end if;

  new.expected_delivery_at := expected_delivery_value;

  if exists (
    select 1 from public.disputes d
    where d.order_id = new.order_id
      and d.category = new.category
      and d.order_item_id is not distinct from new.order_item_id
      and d.status not in ('resolved', 'rejected', 'closed')
  ) then
    raise exception 'An active dispute already exists for this order issue.';
  end if;

  return new;
end;
$$;

-- Ensure the customer submission guard is attached to every new dispute.
drop trigger if exists validate_customer_dispute_owner on public.disputes;
create trigger validate_customer_dispute_owner
before insert on public.disputes
for each row execute function public.validate_customer_dispute_ownership();

commit;
