import { supabase } from '../config/supabase.js';
import { getProducts, readWishlist } from '../data/products.js';
import { writeStorage } from '../utils/storage.js';
import { normalizePhoneNumber } from './authService.js';

function client() {
  if (!supabase) throw new Error('Supabase is not configured. Check your environment settings.');
  return supabase;
}

async function currentUser() {
  const { data, error } = await client().auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error('Please sign in to access your account.');
  return data.user;
}

export async function getCustomerAccount() {
  const user = await currentUser();
  const [
    profile,
    addresses,
    orders,
    wishlist,
    notifications,
    returns,
    disputes,
    reviews,
    refunds,
    coupons,
    couponRedemptions,
  ] = await Promise.all([
    client()
      .from('profiles')
      .select('id,full_name,phone,created_at')
      .eq('id', user.id)
      .single(),

    client()
      .from('addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false }),

    client()
      .from('orders')
      .select('*,order_items(*),payments(id,status,amount,currency,paid_at),shipments(*,shipment_tracking_events(*)),order_status_history(*)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('wishlists')
      .select('id,product_id,created_at,products(id,name,slug,price,currency,image_url,images,inventory(quantity_on_hand,quantity_reserved))')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('returns')
      .select('*,orders(order_number,status)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('disputes')
      .select('*,orders(order_number,status)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('reviews')
      .select('*,products(name,slug)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('refunds')
      .select('*,orders!inner(order_number,status,user_id)')
      .eq('orders.user_id', user.id)
      .order('created_at', { ascending: false }),

    client()
      .from('coupons')
      .select('id,code,description,discount_type,discount_value,minimum_order_amount,maximum_discount_amount,usage_per_customer,starts_at,expires_at,created_at')
      .eq('active', true)
      .order('created_at', { ascending: false }),

    client()
      .from('coupon_redemptions')
      .select('coupon_id,redeemed_at')
      .eq('user_id', user.id)
      .order('redeemed_at', { ascending: false }),
  ]);
  for (const result of [profile, addresses, orders, wishlist, notifications, returns, disputes, reviews, refunds, coupons, couponRedemptions]) {
    if (result.error) throw result.error;
  }
  return {
    user,
    profile: profile.data,
    addresses: addresses.data || [],
    orders: orders.data || [],
    wishlist: wishlist.data || [],
    notifications: notifications.data || [],
    returns: returns.data || [],
    disputes: disputes.data || [],
    reviews: reviews.data || [],
    refunds: refunds.data || [],
    coupons: coupons.data || [],
    couponRedemptions: couponRedemptions.data || [],
  };
}

export async function updateCustomerProfile({ full_name, phone }) {
  const user = await currentUser();
  const { error } = await client().from('profiles').update({
    full_name: String(full_name || '').trim(),
    phone: phone ? normalizePhoneNumber(phone) : null,
  }).eq('id', user.id);
  if (error) throw error;
}

export async function saveCustomerAddress(address) {
  const user = await currentUser();
  const payload = {
    recipient_name: String(address.recipient_name || '').trim(),
    phone: String(address.phone || '').trim(),
    address_line1: String(address.address_line1 || '').trim(),
    address_line2: String(address.address_line2 || '').trim() || null,
    delivery_instructions: String(address.delivery_instructions || '').trim() || null,
    city: String(address.city || '').trim(),
    state: String(address.state || '').trim(),
    postal_code: String(address.postal_code || '').trim() || null,
    country: String(address.country || 'Nigeria').trim(),
    is_default: Boolean(address.is_default),
  };
  if (!payload.recipient_name || !payload.phone || !payload.address_line1 || !payload.city || !payload.state || !payload.country) {
    throw new Error('Complete the required delivery address fields.');
  }
  const { data: existingAddresses, error: lookupError } = await client().from('addresses').select('id,is_default').eq('user_id', user.id);
  if (lookupError) throw lookupError;
  if (payload.is_default || !existingAddresses?.length) {
    const { error: resetError } = await client().from('addresses').update({ is_default: false }).eq('user_id', user.id);
    if (resetError) throw resetError;
    payload.is_default = true;
  }
  const query = address.id
    ? client().from('addresses').update(payload).eq('id', address.id).eq('user_id', user.id)
    : client().from('addresses').insert({ ...payload, user_id: user.id });
  const { error } = await query;
  if (error) throw error;
}

export async function deleteCustomerAddress(addressId) {
  const user = await currentUser();
  const { error } = await client().from('addresses').delete().eq('id', addressId).eq('user_id', user.id);
  if (error) throw error;
}

export async function addCustomerWishlistItem(productId) {
  const user = await currentUser();
  const { error } = await client().from('wishlists').upsert(
    { user_id: user.id, product_id: productId },
    { onConflict: 'user_id,product_id', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function removeCustomerWishlistItem(productId) {
  const user = await currentUser();
  const { error } = await client().from('wishlists').delete().eq('user_id', user.id).eq('product_id', productId);
  if (error) throw error;
}

export async function requestCustomerOrderCancellation(orderId, reason, details = '') {
  const { data, error } = await client().rpc('request_shopco_order_cancellation', {
    p_order_id: orderId,
    p_reason: reason,
    p_details: details,
  });
  if (error) throw error;
  return data;
}

export async function markCustomerNotificationRead(notificationId) {
  const user = await currentUser();
  const { error } = await client().from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', user.id);
  if (error) throw error;
}

export async function submitCustomerReview({ productId, orderItemId, rating, title, body }) {
  const user = await currentUser();
  const { error } = await client().from('reviews').insert({
    user_id: user.id,
    product_id: productId,
    order_item_id: orderItemId,
    rating: Number(rating),
    title: String(title || '').trim() || null,
    body: String(body || '').trim(),
    status: 'pending',
    verified_purchase: true,
  });
  if (error) throw error;
}

export async function sendCustomerDisputeMessage(disputeId, message, attachmentPaths = []) {
  const user = await currentUser();
  const { error } = await client().from('dispute_messages').insert({
    dispute_id: disputeId,
    sender_id: user.id,
    message: String(message || '').trim(),
    attachment_urls: attachmentPaths,
  });
  if (error) throw error;
}

export async function getCustomerDisputeMessages(disputeId) {
  await currentUser();
  const { data, error } = await client().from('dispute_messages')
    .select('id,dispute_id,sender_id,message,attachment_urls,created_at')
    .eq('dispute_id', disputeId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}


export async function isCustomerWishlistProductSaved(productSlug) {
  const user = await currentUser();
  const { data: product, error: productError } = await client().from('products')
    .select('id').eq('slug', productSlug).maybeSingle();
  if (productError) throw productError;
  if (!product) return false;
  const { data, error } = await client().from('wishlists')
    .select('id').eq('user_id', user.id).eq('product_id', product.id).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function toggleCustomerWishlistBySlug(productSlug) {
  const user = await currentUser();
  const { data: product, error: productError } = await client().from('products')
    .select('id').eq('slug', productSlug).maybeSingle();
  if (productError) throw productError;
  if (!product) throw new Error('This product is not available in the online catalogue.');
  const { data: existing, error: lookupError } = await client().from('wishlists')
    .select('id').eq('user_id', user.id).eq('product_id', product.id).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) {
    const { error } = await client().from('wishlists').delete()
      .eq('id', existing.id).eq('user_id', user.id);
    if (error) throw error;
    return false;
  }
  const { error } = await client().from('wishlists').insert({ user_id: user.id, product_id: product.id });
  if (error) throw error;
  return true;
}


export async function getCustomerSupportRecords() {
  const user = await currentUser();
  const [returns, disputes, refunds, evidenceRequests, contactMessages] = await Promise.all([
    client().from('returns').select('*,orders(order_number,status)').eq('user_id', user.id).order('created_at', { ascending: false }),
    client().from('disputes').select('*,orders(order_number,status)').eq('user_id', user.id).order('created_at', { ascending: false }),
    client().from('refunds').select('*,orders!inner(order_number,status,user_id)').eq('orders.user_id', user.id).order('created_at', { ascending: false }),
    client().from('support_evidence_requests').select('*').eq('customer_id', user.id).order('created_at', { ascending: false }),
    client().from('contact_messages').select('*,contact_message_replies(*)').eq('user_id', user.id).order('created_at', { ascending: false }),
  ]);
  if (returns.error) throw returns.error;
  if (disputes.error) throw disputes.error;
  if (refunds.error) throw refunds.error;
  if (evidenceRequests.error) throw evidenceRequests.error;
  if (contactMessages.error) throw contactMessages.error;
  return {
    returns: returns.data || [],
    disputes: disputes.data || [],
    refunds: refunds.data || [],
    evidenceRequests: evidenceRequests.data || [],
    contactMessages: contactMessages.data || [],
  };
}

export async function fulfilSupportEvidenceRequest(requestId, attachmentPaths) {
  const { error } = await client().from('support_evidence_requests')
    .update({
      status: 'fulfilled',
      fulfilled_at: new Date().toISOString(),
      attachment_paths: attachmentPaths,
    })
    .eq('id', requestId)
    .eq('status', 'pending');
  if (error) throw error;
}

export async function getPublishedProductReviews(productSlug) {
  const { data: product, error: productError } = await client().from('products')
    .select('id').eq('slug', productSlug).maybeSingle();
  if (productError) throw productError;
  if (!product) return [];
  const { data, error } = await client().from('reviews')
    .select('id,rating,title,body,verified_purchase,created_at')
    .eq('product_id', product.id)
    .eq('status', 'published')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data || [];
}


export async function createCustomerRefundRequest({ orderId, paymentId, amount, reason, returnId = null }) {
  const user = await currentUser();
  const { error } = await client().from('refunds').insert({
    order_id: orderId,
    payment_id: paymentId || null,
    return_id: returnId,
    amount: Number(amount),
    currency: 'NGN',
    provider: 'paystack',
    status: 'requested',
    reason: String(reason || '').trim(),
  });
  if (error) throw error;
}


/** Merge guest browser wishlist items into the signed-in customer's account. */
export async function syncGuestWishlist() {
  const user = await currentUser();
  const guestIds = readWishlist();
  if (!Array.isArray(guestIds) || !guestIds.length) return;
  const localProducts = getProducts();
  const rows = [];
  for (const guestId of guestIds) {
    const localProduct = localProducts.find((item) => String(item.id) === String(guestId));
    if (!localProduct) continue;
    const slug = localProduct.slug || localProduct.name.toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const { data: product, error } = await client().from('products')
      .select('id').eq('slug', slug).maybeSingle();
    if (error) throw error;
    if (product) rows.push({ user_id: user.id, product_id: product.id });
  }
  if (rows.length) {
    const { error } = await client().from('wishlists').upsert(rows, {
      onConflict: 'user_id,product_id', ignoreDuplicates: true,
    });
    if (error) throw error;
  }
  writeStorage('shopco-wishlist', []);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('shopco-wishlist-updated'));
}


/** Fetch one order only when it belongs to the currently authenticated customer. */
export async function getCustomerOrderById(orderId) {
  const user = await currentUser();
  const { data, error } = await client().from('orders')
    .select('*,order_items(*),payments(id,provider,reference,status,amount,currency,paid_at,created_at,failure_code,failure_message,abandoned_at,cancelled_at),shipments(*,shipment_tracking_events(*)),order_status_history(*)')
    .eq('id', orderId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This order could not be found in your account.');
  return data;
}


export async function getStoreReturnPolicy() {
  const { data, error } = await client().from('store_settings')
    .select('setting_value').eq('setting_key', 'return_policy').maybeSingle();
  if (error) throw error;
  return data?.setting_value || {
    enabled: true, return_window_days: 14, opened_or_used_eligible: false,
    return_shipping_paid_by: 'customer', refund_processing_days: 7,
    conditions: 'Items must be returned in their original condition.',
  };
}

export async function submitCustomerReturn({
  orderId, orderItemId, quantity, reason, details, itemCondition,
  preferredResolution, attachmentPaths = [],
}) {
  const { data, error } = await client().rpc('request_shopco_return', {
    p_order_id: orderId,
    p_order_item_id: orderItemId,
    p_quantity: Number(quantity),
    p_reason: reason,
    p_details: details || '',
    p_item_condition: itemCondition || 'unopened',
    p_preferred_resolution: preferredResolution || 'refund',
    p_attachment_paths: attachmentPaths,
  });
  if (error) throw error;
  return data;
}

export async function submitCustomerDispute({
  orderId, orderItemId, category, description, requestedResolution,
  evidencePaths = [],
}) {
  const { data, error } = await client().rpc('request_shopco_dispute', {
    p_order_id: orderId,
    p_order_item_id: orderItemId || null,
    p_category: category,
    p_description: description,
    p_requested_resolution: requestedResolution,
    p_evidence_paths: evidencePaths,
  });
  if (error) throw error;
  return data;
}

export async function getCustomerSupportCases() {
  const user = await currentUser();
  const [returns, disputes, evidenceRequests, policy, disputePolicy, orders] = await Promise.all([
    client().from('returns')
      .select('*,orders(order_number,status),order_items(product_name,quantity),return_status_history(*)')
      .eq('user_id', user.id).order('created_at', { ascending: false }),
    client().from('disputes')
      .select('*,orders(order_number,status,created_at),order_items(product_name,quantity),dispute_messages(*),dispute_status_history(*)')
      .eq('user_id', user.id).order('created_at', { ascending: false }),
    client().from('support_evidence_requests').select('*')
      .eq('customer_id', user.id).order('created_at', { ascending: false }),
    client().from('store_settings').select('setting_value').eq('setting_key', 'return_policy').maybeSingle(),
    client().from('store_settings').select('setting_value').eq('setting_key', 'dispute_policy').maybeSingle(),
    client().from('orders').select('id,order_number,status,created_at,updated_at,total,order_items(id,product_id,product_name,quantity,unit_price),shipments(delivered_at,status,estimated_delivery_at)').eq('user_id', user.id).order('created_at', { ascending: false }),
  ]);
  for (const result of [returns, disputes, evidenceRequests, policy, disputePolicy, orders]) {
    if (result.error) throw result.error;
  }
  return {
    returns: returns.data || [],
    disputes: disputes.data || [],
    evidenceRequests: evidenceRequests.data || [],
    returnPolicy: policy.data?.setting_value || {},
    disputePolicy: disputePolicy.data?.setting_value || {},
    orders: orders.data || [],
  };
}

export async function fulfilCustomerEvidenceRequest(requestId, attachmentPaths) {
  const user = await currentUser();
  if (!attachmentPaths?.length) throw new Error('Attach at least one evidence file.');
  const { error } = await client().from('support_evidence_requests').update({
    status: 'fulfilled',
    fulfilled_at: new Date().toISOString(),
    attachment_paths: attachmentPaths,
  }).eq('id', requestId).eq('customer_id', user.id).eq('status', 'pending');
  if (error) throw error;
}
