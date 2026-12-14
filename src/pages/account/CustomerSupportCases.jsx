import { useCallback, useEffect, useState } from 'react';
import {
  fulfilCustomerEvidenceRequest,
  getCustomerSupportCases,
  sendCustomerDisputeMessage,
  submitCustomerDispute,
  submitCustomerReturn,
} from '../../services/customerAccountService.js';
import { createAttachmentSignedUrl, uploadCustomerAttachment } from '../../services/storageService.js';
import { money } from '../../services/storeService.js';

const RETURN_REASONS = [
  ['damaged', 'Damaged product'],
  ['wrong_product', 'Wrong product delivered'],
  ['missing_item', 'Missing item'],
  ['not_as_described', 'Product not as described'],
  ['defective', 'Defective product'],
  ['other', 'Other'],
];
const DISPUTE_REASONS = [
  ['wrong_product', 'Wrong product delivered'],
  ['damaged', 'Product arrived damaged'],
  ['defective', 'Defective product'],
  ['missing_item', 'Missing item'],
  ['not_as_described', 'Product differs from description'],
  ['not_delivered', 'Order not delivered'],
  ['refund_delayed', 'Refund not processed on time'],
  ['other', 'Other order-related issue'],
];
const RETURN_STATUSES = ['requested','under_review','approved','rejected','awaiting_return_shipment','return_in_transit','item_received','refund_processing','completed','cancelled'];
const DISPUTE_STATUSES = ['open','under_review','awaiting_customer_response','awaiting_internal_investigation','resolution_proposed','resolved','rejected','escalated','closed'];
const date = (value) => value ? new Date(value).toLocaleString() : '—';
const label = (value) => String(value || '').replaceAll('_', ' ');


function CaseEvidenceLinks({ paths = [], bucket }) {
  const [links, setLinks] = useState([]);
  const key = paths.join('|');
  useEffect(() => {
    let active = true;
    Promise.all(paths.map(async (path) => {
      try { return { path, url: await createAttachmentSignedUrl(bucket, path) }; }
      catch { return null; }
    })).then((rows) => { if (active) setLinks(rows.filter(Boolean)); });
    return () => { active = false; };
  }, [bucket, key]);
  if (!paths.length) return null;
  return <p>{links.map((item) => <a key={item.path} href={item.url} target="_blank" rel="noreferrer">View attachment · {item.path.split('/').pop()}</a>)}</p>;
}

async function uploadFiles(files, type) {
  const selected = Array.from(files || []);
  if (selected.length > 5) throw new Error('You can attach up to five files.');
  const uploaded = [];
  for (const file of selected) uploaded.push(await uploadCustomerAttachment(file, type));
  return uploaded.map((item) => item.path);
}

function disputeDeadline(order, policy = {}) {
  if (['pending_payment', 'cancelled'].includes(order.status) || policy.enabled === false) return null;
  const shipments = order.shipments || [];
  const deliveredAt = shipments.map((shipment) => shipment.delivered_at).filter(Boolean).sort().at(-1)
    || (order.status === 'delivered' ? order.updated_at : null);
  const expectedAt = shipments.map((shipment) => shipment.estimated_delivery_at).filter(Boolean).sort().at(-1);
  const days = deliveredAt
    ? Number(policy.delivered_order_deadline_days ?? policy.submission_window_days ?? 30)
    : expectedAt
      ? Number(policy.non_delivery_grace_days ?? 3)
      : Number(policy.non_delivery_fallback_days ?? policy.non_delivery_deadline_days ?? 45);
  const reference = deliveredAt || expectedAt || order.created_at;
  if (!reference || !Number.isFinite(days) || days < 1) return null;
  const deadline = new Date(new Date(reference).getTime() + days * 86400000);
  return deadline.getTime() >= Date.now() ? { deadline, basis: deliveredAt ? 'delivery' : expectedAt ? 'estimated delivery' : 'order date' } : null;
}

function canReturn(order, item, policy) {
  if (!['delivered','return_requested','returned','refund_processing','refunded'].includes(order.status)) return false;
  const deliveredAt = order.shipments?.map((shipment) => shipment.delivered_at).filter(Boolean).sort().at(-1) || order.updated_at;
  const days = Number(policy.return_window_days ?? 14);
  if (!deliveredAt || Date.now() > new Date(deliveredAt).getTime() + days * 86400000) return false;
  if ((policy.non_returnable_product_ids || []).includes(item.product_id)) return false;
  if (Array.isArray(policy.eligible_product_ids) && policy.eligible_product_ids.length && !policy.eligible_product_ids.includes(item.product_id)) return false;
  return policy.enabled !== false;
}

export default function CustomerSupportCases() {
  const [workspace, setWorkspace] = useState({ returns: [], disputes: [], evidenceRequests: [], orders: [], returnPolicy: {}, disputePolicy: {} });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [returnForm, setReturnForm] = useState({ orderId: '', orderItemId: '', quantity: 1, reason: 'damaged', details: '', condition: 'unopened', resolution: 'refund' });
  const [disputeForm, setDisputeForm] = useState({ orderId: '', orderItemId: '', category: 'wrong_product', description: '', resolution: 'full_refund' });
  const [messageDrafts, setMessageDrafts] = useState({});

  const refresh = useCallback(async () => {
    setLoading(true);
    try { setWorkspace(await getCustomerSupportCases()); }
    catch (error) { setNotice(error.message || 'Your support cases could not be loaded.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const act = async (callback, success) => {
    setBusy(true);
    setNotice('');
    try { await callback(); setNotice(success); await refresh(); }
    catch (error) { setNotice(error.message || 'The request could not be completed.'); }
    finally { setBusy(false); }
  };

  const eligibleItems = workspace.orders.flatMap((order) =>
    (order.order_items || []).filter((item) => canReturn(order, item, workspace.returnPolicy))
      .map((item) => ({ ...item, order_number: order.order_number, order_id: order.id }))
  );
  const selectedReturnItem = eligibleItems.find((item) => item.id === returnForm.orderItemId);
  const eligibleDisputeOrders = workspace.orders.filter((order) => disputeDeadline(order, workspace.disputePolicy));
  const selectedDisputeDeadline = eligibleDisputeOrders.find((order) => order.id === disputeForm.orderId);

  const activeEvidenceRequests = workspace.evidenceRequests.filter((item) => item.status === 'pending');

  const createReturn = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    await act(async () => {
      const paths = await uploadFiles(new FormData(form).getAll('evidence'), 'returns');
      await submitCustomerReturn({
        orderId: returnForm.orderId,
        orderItemId: returnForm.orderItemId,
        quantity: returnForm.quantity,
        reason: returnForm.reason,
        details: returnForm.details,
        itemCondition: returnForm.condition,
        preferredResolution: returnForm.resolution,
        attachmentPaths: paths,
      });
      setReturnForm({ orderId: '', orderItemId: '', quantity: 1, reason: 'damaged', details: '', condition: 'unopened', resolution: 'refund' });
      form.reset();
    }, 'Your return request has been submitted.');
  };

  const createDispute = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    await act(async () => {
      const paths = await uploadFiles(new FormData(form).getAll('evidence'), 'disputes');
      await submitCustomerDispute({
        orderId: disputeForm.orderId,
        orderItemId: disputeForm.orderItemId,
        category: disputeForm.category,
        description: disputeForm.description,
        requestedResolution: disputeForm.resolution,
        evidencePaths: paths,
      });
      setDisputeForm({ orderId: '', orderItemId: '', category: 'wrong_product', description: '', resolution: 'full_refund' });
      form.reset();
    }, 'Your dispute has been opened. You can follow its progress below.');
  };

  const sendMessage = (event, dispute) => {
    event.preventDefault();
    const form = event.currentTarget;
    act(async () => {
      const paths = await uploadFiles(new FormData(form).getAll('evidence'), 'disputes');
      await sendCustomerDisputeMessage(dispute.id, messageDrafts[dispute.id] || '', paths);
      setMessageDrafts((current) => ({ ...current, [dispute.id]: '' }));
      form.reset();
    }, 'Your message has been sent to the support team.');
  };

  const fulfilEvidence = (event, request) => {
    event.preventDefault();
    const form = event.currentTarget;
    act(async () => {
      const paths = await uploadFiles(new FormData(form).getAll('evidence'), request.case_type === 'return' ? 'returns' : 'disputes');
      await fulfilCustomerEvidenceRequest(request.id, paths);
      form.reset();
    }, 'Additional evidence has been submitted.');
  };

  if (loading) return <section className="account-content"><p>Loading your returns and support cases...</p></section>;

  return <div className="customer-support-cases">
    <section className="account-record">
      <h2>Return policy</h2>
      <p>{workspace.returnPolicy.conditions || 'Items must be returned in their original condition.'}</p>
      <p>Return window: {workspace.returnPolicy.return_window_days ?? 14} days from delivery.</p>
      <p>Opened or used products: {workspace.returnPolicy.opened_or_used_eligible ? 'May be eligible after review.' : 'Not eligible.'}</p>
      <p>Return delivery cost: {workspace.returnPolicy.return_shipping_paid_by === 'store' ? 'Covered by SHOP.CO.' : 'Paid by the customer, unless otherwise approved.'}</p>
      <p>Refund processing target: {workspace.returnPolicy.refund_processing_days ?? 7} days after approval and receipt, where applicable.</p>
      {workspace.returnPolicy.non_refundable_note && <p>{workspace.returnPolicy.non_refundable_note}</p>}
    </section>

    <section className="account-record">
      <h2>Request a return</h2>
      <p>Returns are available for eligible delivered items within the configured return window. Final eligibility is checked securely by the database.</p>
      <form className="account-form" onSubmit={createReturn}>
        <label className="field-full">Purchased item
          <select required value={returnForm.orderItemId} onChange={(event) => {
            const item = eligibleItems.find((row) => row.id === event.target.value);
            setReturnForm((current) => ({ ...current, orderItemId: item?.id || '', orderId: item?.order_id || '', quantity: 1 }));
          }}>
            <option value="">Select an eligible order item</option>
            {eligibleItems.map((item) => <option key={item.id} value={item.id}>{item.order_number} · {item.product_name} (purchased {item.quantity})</option>)}
          </select>
        </label>
        <label>Quantity<input type="number" min="1" max={selectedReturnItem?.quantity || 1} value={returnForm.quantity} onChange={(event) => setReturnForm((current) => ({ ...current, quantity: Number(event.target.value) }))} required /></label>
        <label>Reason<select value={returnForm.reason} onChange={(event) => setReturnForm((current) => ({ ...current, reason: event.target.value }))}>{RETURN_REASONS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <label>Item condition<select value={returnForm.condition} onChange={(event) => setReturnForm((current) => ({ ...current, condition: event.target.value }))}><option value="unopened">Unopened / unused</option><option value="opened">Opened</option><option value="used">Used</option><option value="damaged">Arrived damaged</option></select></label>
        <label>Preferred resolution<select value={returnForm.resolution} onChange={(event) => setReturnForm((current) => ({ ...current, resolution: event.target.value }))}><option value="refund">Refund</option><option value="replacement">Replacement</option><option value="store_credit">Store credit</option><option value="other">Other agreed resolution</option></select></label>
        <label className="field-full">Describe the issue<textarea rows="4" maxLength={3000} value={returnForm.details} onChange={(event) => setReturnForm((current) => ({ ...current, details: event.target.value }))} /></label>
        <label className="field-full">Supporting images or PDF (up to 5 files)<input name="evidence" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
        <button className="account-primary" disabled={busy || !eligibleItems.length}>Submit return request</button>
      </form>
      {!eligibleItems.length && <p>No currently eligible delivered items were found in your order history.</p>}
    </section>

    <section className="account-record">
      <h2>Open a dispute</h2>
      <p>Use a dispute when an order, delivery, product or refund has not met expectations. Duplicate active disputes for the same issue are blocked.</p>
      {workspace.disputePolicy.enabled === false
        ? <p>Dispute submissions are temporarily disabled. Please contact SHOP.CO support if you need help with an existing order.</p>
        : <p>Submission deadlines: delivered orders — {workspace.disputePolicy.delivered_order_deadline_days ?? workspace.disputePolicy.submission_window_days ?? 30} days after delivery; orders not yet delivered — {workspace.disputePolicy.non_delivery_grace_days ?? 3} days after the estimated delivery date. If no delivery estimate is available, the fallback deadline is {workspace.disputePolicy.non_delivery_fallback_days ?? workspace.disputePolicy.non_delivery_deadline_days ?? 45} days after ordering. The database checks the deadline when you submit.</p>}
      <form className="account-form" onSubmit={createDispute}>
        <label className="field-full">Order<select required value={disputeForm.orderId} onChange={(event) => setDisputeForm((current) => ({ ...current, orderId: event.target.value, orderItemId: '' }))}><option value="">Select an eligible order</option>{eligibleDisputeOrders.map((order) => <option key={order.id} value={order.id}>{order.order_number} · {label(order.status)}</option>)}</select></label>
        <label className="field-full">Affected product (optional)<select value={disputeForm.orderItemId} onChange={(event) => setDisputeForm((current) => ({ ...current, orderItemId: event.target.value }))}><option value="">Entire order / delivery</option>{(workspace.orders.find((order) => order.id === disputeForm.orderId)?.order_items || []).map((item) => <option key={item.id} value={item.id}>{item.product_name}</option>)}</select></label>
        <label>Category<select value={disputeForm.category} onChange={(event) => setDisputeForm((current) => ({ ...current, category: event.target.value }))}>{DISPUTE_REASONS.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <label>Requested resolution<select value={disputeForm.resolution} onChange={(event) => setDisputeForm((current) => ({ ...current, resolution: event.target.value }))}><option value="full_refund">Full refund</option><option value="partial_refund">Partial refund</option><option value="replacement">Replacement</option><option value="return_and_refund">Return and refund</option><option value="other">Other</option></select></label>
        <label className="field-full">Describe what happened<textarea rows="5" minLength={10} maxLength={5000} required value={disputeForm.description} onChange={(event) => setDisputeForm((current) => ({ ...current, description: event.target.value }))} /></label>
        <label className="field-full">Supporting images or PDF (up to 5 files)<input name="evidence" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
        {selectedDisputeDeadline && <p className="field-full">Submission deadline for this order: {selectedDisputeDeadline.deadline.toLocaleString()} ({selectedDisputeDeadline.basis}).</p>}
        <button className="account-primary" disabled={busy || !eligibleDisputeOrders.length || !disputeForm.orderId || workspace.disputePolicy.enabled === false}>Submit dispute</button>
        {!eligibleDisputeOrders.length && workspace.disputePolicy.enabled !== false && <p>No orders are currently within the dispute submission deadlines.</p>}
      </form>
    </section>

    <section>
      <h2>Your return requests</h2>
      {workspace.returns.map((item) => <article className="account-record" key={item.id}>
        <strong>{item.orders?.order_number} · {item.order_items?.product_name || 'Product'}</strong>
        <p>Status: {label(item.status)} · Quantity: {item.quantity}</p>
        <p>Reason: {label(item.reason)} · Preferred resolution: {label(item.preferred_resolution)}</p>
        {item.return_tracking_number && <p>Return shipment: {item.return_carrier || 'Carrier'} · Tracking {item.return_tracking_number}</p>}
        {item.resolution_explanation && <p>Decision: {item.resolution_explanation}</p>}
        <CaseEvidenceLinks bucket="return-attachments" paths={item.attachment_paths || []} />
        <ol className="order-history-timeline">{(item.return_status_history || []).map((event) => <li key={event.id}><strong>{label(event.to_status)}</strong><small>{date(event.created_at)}</small>{event.note && <p>{event.note}</p>}</li>)}</ol>
        {item.status === 'approved' && <p>Next step: package the item and wait for return shipment instructions.</p>}
      </article>)}
      {!workspace.returns.length && <p>No return requests submitted yet.</p>}
    </section>

    <section>
      <h2>Your disputes</h2>
      {workspace.disputes.map((item) => <article className="account-record" key={item.id}>
        <strong>{item.orders?.order_number} · {item.subject}</strong>
        <p>Status: {label(item.status)} · Submitted {date(item.created_at)}</p>
        <p>{item.description}</p>
        {item.resolution_explanation && <p>Resolution: {label(item.resolution_type)} · {item.resolution_explanation}</p>}
        {Number(item.financial_impact || 0) > 0 && <p>Recorded financial impact: {money(item.financial_impact)}</p>}
        <CaseEvidenceLinks bucket="customer-evidence" paths={[
          ...(item.evidence_paths || []),
          ...((item.dispute_messages || []).flatMap((message) => message.attachment_urls || [])),
        ]} />
        <ol className="order-history-timeline">{(item.dispute_status_history || []).map((event) => <li key={event.id}><strong>{label(event.to_status)}</strong><small>{date(event.created_at)}</small>{event.note && <p>{event.note}</p>}</li>)}</ol>
        <h3>Conversation</h3>
        {(item.dispute_messages || []).map((message) => <div className="account-record" key={message.id}><small>{message.sender_id === item.user_id ? 'You' : 'SHOP.CO support'} · {date(message.created_at)}</small><p>{message.message}</p><CaseEvidenceLinks bucket="customer-evidence" paths={message.attachment_urls || []} /></div>)}
        {!['resolved','rejected','closed'].includes(item.status) && <form className="account-form" onSubmit={(event) => sendMessage(event, item)}>
          <label className="field-full">Send a message<textarea rows="3" required value={messageDrafts[item.id] || ''} onChange={(event) => setMessageDrafts((current) => ({ ...current, [item.id]: event.target.value }))} /></label>
          <label className="field-full">Attach evidence<input name="evidence" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
          <button className="account-primary" disabled={busy}>Send message</button>
        </form>}
      </article>)}
      {!workspace.disputes.length && <p>You have not opened any disputes.</p>}
    </section>

    <section>
      <h2>Additional information requested by support</h2>
      {activeEvidenceRequests.map((request) => <article className="account-record" key={request.id}>
        <strong>{request.case_type === 'return' ? 'Return request' : 'Dispute'} · {date(request.created_at)}</strong>
        <p>{request.request_note}</p>
        <form className="account-form" onSubmit={(event) => fulfilEvidence(event, request)}>
          <label className="field-full">Upload requested evidence<input name="evidence" type="file" multiple required accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
          <button className="account-primary" disabled={busy}>Submit evidence</button>
        </form>
      </article>)}
      {!activeEvidenceRequests.length && <p>No additional evidence has been requested.</p>}
    </section>
  </div>;
}
