import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { money } from '../../services/storeService.js';
import { addToCart, getProducts, getProductAvailability, readCart, saveCart } from '../../data/products.js';
import { persistCustomerCart } from '../../services/cartService.js';
import {
  addCustomerWishlistItem,
  syncGuestWishlist,
  deleteCustomerAddress,
  getCustomerAccount,
  markCustomerNotificationRead,
  removeCustomerWishlistItem,
  requestCustomerOrderCancellation,
  saveCustomerAddress,
  submitCustomerReview,
  updateCustomerProfile,
} from '../../services/customerAccountService.js';
import { changeCustomerPassword, normalizePhoneNumber, validatePassword } from '../../services/authService.js';
import CustomerSupportCases from './CustomerSupportCases.jsx';
import '../../styles/account.css';
import SkeletonLoader from '../../components/ui/SkeletonLoader.jsx';

const navigation = [
  ['/account/profile', 'My ShopCo Account'],
  ['/account/orders', 'Orders'],
  ['/account/notifications', 'Inbox'],
  ['/account/reviews', 'Pending Reviews'],
  ['/account/vouchers', 'Vouchers'],
  ['/wishlist', 'Wishlist'],
];

const blankAddress = {
  recipient_name: '', phone: '', address_line1: '', address_line2: '', delivery_instructions: '',
  city: '', state: '', postal_code: '', country: 'Nigeria', is_default: false,
};

const orderStatusLabel = (status) => status === 'paid' ? 'Confirmed' : String(status || '').replaceAll('_', ' ');
const date = (value) => value ? new Date(value).toLocaleDateString() : '—';
const imageFor = (product) => product?.image_url || product?.images?.[0] || '/images/placeholder.png';

export default function AccountPage({ section = 'overview' }) {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [profile, setProfile] = useState({ full_name: '', phone: '' });
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' });
  const [address, setAddress] = useState(blankAddress);
  const [editingAddress, setEditingAddress] = useState(false);
  const [review, setReview] = useState({ orderItemId: '', productId: '', rating: 5, title: '', body: '' });

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await syncGuestWishlist();
      const result = await getCustomerAccount();
      setAccount(result);
      setProfile({
        full_name: result.profile?.full_name || user.user_metadata?.full_name || '',
        phone: result.profile?.phone || '',
      });
    } catch (error) {
      setNotice(error.message || 'Your account information could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const run = async (action, successMessage) => {
    setBusy(true);
    setNotice('');
    try {
      await action();
      setNotice(successMessage);
      await refresh();
    } catch (error) {
      setNotice(error.message || 'The action could not be completed.');
    } finally {
      setBusy(false);
    }
  };

  const eligibleReviewItems = useMemo(() => (account?.orders || [])
    .filter((order) => ['paid', 'processing', 'shipped', 'delivered'].includes(order.status))
    .flatMap((order) => (order.order_items || []).map((item) => ({ ...item, order_number: order.order_number })))
    .filter((item) => item.product_id), [account]);

  const saveProfile = (event) => {
    event.preventDefault();
    try { if (profile.phone.trim()) normalizePhoneNumber(profile.phone); }
    catch (error) { setNotice(error.message); return; }
    run(() => updateCustomerProfile(profile), 'Your personal information has been updated.');
  };

  const submitAddress = (event) => {
    event.preventDefault();
    run(async () => {
      await saveCustomerAddress(address);
      setAddress(blankAddress);
      setEditingAddress(false);
    }, 'Your delivery address has been saved.');
  };

  const editAddress = (item) => {
    setAddress({
      recipient_name: item.recipient_name || '',
      phone: item.phone || '',
      address_line1: item.address_line1 || '',
      address_line2: item.address_line2 || '',
      delivery_instructions: item.delivery_instructions || '',
      city: item.city || '',
      state: item.state || '',
      postal_code: item.postal_code || '',
      country: item.country || 'Nigeria',
      is_default: Boolean(item.is_default),
      id: item.id,
    });
    setEditingAddress(true);
  };

  const submitReview = (event) => {
    event.preventDefault();
    run(async () => {
      await submitCustomerReview(review);
      setReview({ orderItemId: '', productId: '', rating: 5, title: '', body: '' });
    }, 'Your review has been submitted for moderation.');
  };

  const cancelOrder = (order) => {
    const reason = window.prompt('Why would you like to cancel this order?', 'Changed my mind');
    if (!reason?.trim()) return;
    run(
      () => requestCustomerOrderCancellation(order.id, reason.trim()),
      'Your cancellation request has been submitted. Pending-payment orders are cancelled immediately; paid or processing orders require review.',
    );
  };

  if (loading && !account) {
    return <main className="account-page"><SkeletonLoader variant="account" label="Loading your account" /></main>;
  }

  if (!account) {
    return <main className="account-page"><h1>Your account</h1><p role="alert">{notice || 'Account information is unavailable.'}</p><button className="account-primary" onClick={refresh}>Try again</button></main>;
  }

  const title = {
    overview: 'My account',
    disputes: 'Disputes',
    profile: 'My Profile',
    addresses: 'Delivery addresses',
    orders: 'Order history',
    tracking: 'Track your orders',
    wishlist: 'My wishlist',
    reviews: 'Product reviews',
    notifications: 'Inbox',
    vouchers: 'My vouchers',
    'support-requests': 'Returns & support',
  }[section] || 'My account';

  return (
    <main className="account-page">
      <header className="account-heading">
        <div><span>YOUR SHOP.CO ACCOUNT</span><h1>{title}</h1><p>Manage your personal information, purchases and customer services.</p></div>
        <button type="button" onClick={signOut}>Sign out</button>
      </header>

      <div className="account-layout">
        <aside className="account-sidebar">
          <b className="account-avatar">{(profile.full_name || user.email || 'S')[0].toUpperCase()}</b>
          <strong>{profile.full_name || 'SHOP.CO customer'}</strong>
          <small>{user.email}</small>
          <nav>{navigation.map(([to, label]) => (
            <NavLink end={to === '/account'} to={to} key={to} className={({ isActive }) => isActive || (to === '/account/profile' && pathname === '/account') ? 'active' : undefined}>{label}</NavLink>
          ))}</nav>
        </aside>

        <section className="account-content">
          {notice && <p className="account-notice" role="status">{notice}</p>}

          {section === 'disputes' && <>
            <h2>Order disputes</h2>
            <CustomerSupportCases />
          </>}

          {section === 'overview' && <>
            <div className="account-overview-intro">
              <div>
                <span className="account-eyebrow">ACCOUNT OVERVIEW</span>
                <h2>Welcome back{profile.full_name ? ', ' + profile.full_name.split(' ')[0] : ''}</h2>
                <p>Here's what's happening with your SHOP.CO account.</p>
              </div>
              <Link className="account-shop-link" to="/shop">Continue shopping <span aria-hidden="true">→</span></Link>
            </div>
            <div className="account-stats">
              <article><span>Total orders</span><strong>{account.orders.length}</strong><small>Your purchase history</small></article>
              <article><span>Saved items</span><strong>{account.wishlist.length}</strong><small>Products on your wishlist</small></article>
              <article><span>To review</span><strong>{eligibleReviewItems.length}</strong><small>Purchased items eligible for review</small></article>
              <article><span>Unread updates</span><strong>{account.notifications.filter((item) => !item.read_at).length}</strong><small>New account notifications</small></article>
            </div>
            <div className="account-shortcuts">
              <Link to="/account/profile"><span className="account-shortcut-icon">☺</span><span><strong>My ShopCo Account</strong><small>Update your name, email and phone number</small></span><b aria-hidden="true">→</b></Link>
              <Link to="/account/orders"><span className="account-shortcut-icon">▤</span><span><strong>Orders</strong><small>View your order history and order details</small></span><b aria-hidden="true">→</b></Link>
              <Link to="/account/notifications"><span className="account-shortcut-icon">✉</span><span><strong>Inbox</strong><small>Read your customer notifications</small></span><b aria-hidden="true">→</b></Link>
              <Link to="/account/reviews"><span className="account-shortcut-icon">★</span><span><strong>Pending Reviews</strong><small>Review products you have purchased</small></span><b aria-hidden="true">→</b></Link>
              <Link to="/account/vouchers"><span className="account-shortcut-icon">%</span><span><strong>Vouchers</strong><small>View available discount vouchers</small></span><b aria-hidden="true">→</b></Link>
              <Link to="/wishlist"><span className="account-shortcut-icon">♡</span><span><strong>Wishlist</strong><small>View your saved products</small></span><b aria-hidden="true">→</b></Link>
            </div>
            <div className="account-section-heading"><div><span className="account-eyebrow">YOUR PURCHASES</span><h3>Recent orders</h3></div><Link to="/account/orders">View all orders <span aria-hidden="true">→</span></Link></div>
            <OrderTable orders={account.orders.slice(0, 5)} onCancel={cancelOrder} busy={busy} />
          </>}

          {section === 'profile' && <>
            <div className="account-overview-intro">
              <div>
                <span className="account-eyebrow">PROFILE DETAILS</span>
                <h2>Personal information</h2>
                <p>Manage the details associated with your SHOP.CO account.</p>
              </div>
            </div>
            <form className="account-form" onSubmit={saveProfile}>
              <label>Full name<input value={profile.full_name} onChange={(event) => setProfile({ ...profile, full_name: event.target.value })} required maxLength={120} /></label>
              <label>Email address<input value={user.email || ''} disabled /></label>
              <label>Phone number<input value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} maxLength={30} /></label>
              <button className="account-primary" disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button>
            </form>
            <p>Your email address is managed through your sign-in settings.</p>
            <div className="account-section-heading">
              <div><span className="account-eyebrow">DELIVERY DETAILS</span><h3>Address book</h3></div>
              <Link to="/account/addresses">Manage addresses →</Link>
            </div>
            {account.addresses.length ? account.addresses.map((item) => (
              <article className="account-record" key={item.id}>
                <strong>{item.recipient_name || 'Delivery address'} {item.is_default && <small>Default address</small>}</strong>
                <p>{[item.address_line1, item.address_line2, item.city, item.state, item.postal_code, item.country].filter(Boolean).join(', ')}</p>
                <p>{item.phone}</p>
              </article>
            )) : <p className="account-empty">You have not added a delivery address yet. <Link to="/account/addresses">Add an address</Link></p>}
            <div className="account-section-heading">
              <div><span className="account-eyebrow">SIGN-IN & SECURITY</span><h3>Change password</h3></div>
              <Link to="/account/security">Security settings →</Link>
            </div>
            <form className="account-form" onSubmit={async (event) => {
              event.preventDefault();
              const passwordError = validatePassword(passwordForm.next);
              if (passwordError) { setNotice(passwordError); return; }
              if (passwordForm.next !== passwordForm.confirm) { setNotice('The new passwords do not match.'); return; }
              setBusy(true);
              setNotice('');
              try {
                await changeCustomerPassword({ currentPassword: passwordForm.current, newPassword: passwordForm.next });
                setNotice('Your password has been changed successfully.');
                setPasswordForm({ current: '', next: '', confirm: '' });
              } catch (error) {
                setNotice(error.message || 'Your password could not be changed.');
              } finally {
                setBusy(false);
              }
            }}>
              <label className="field-full">Current password<input type="password" autoComplete="current-password" value={passwordForm.current} onChange={(event) => setPasswordForm({ ...passwordForm, current: event.target.value })} required /></label>
              <label>New password<input type="password" autoComplete="new-password" minLength={8} value={passwordForm.next} onChange={(event) => setPasswordForm({ ...passwordForm, next: event.target.value })} required /></label>
              <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} value={passwordForm.confirm} onChange={(event) => setPasswordForm({ ...passwordForm, confirm: event.target.value })} required /></label>
              <button className="account-primary" disabled={busy}>{busy ? "Updating..." : "Change password"}</button>
            </form>
          </>}

          {section === 'addresses' && <>
            <h2>Saved delivery addresses</h2>
            {account.addresses.map((item) => <article className="account-record" key={item.id}>
              <strong>{item.recipient_name} {item.is_default && <small>Default</small>}</strong>
              <p>{item.address_line1}{item.address_line2 ? ', ' + item.address_line2 : ''}, {item.city}, {item.state}, {item.country}</p>
              <p>{item.phone}</p>
              {item.delivery_instructions && <p>Delivery instructions: {item.delivery_instructions}</p>}
              <button type="button" onClick={() => editAddress(item)}>Edit</button>
              <button type="button" disabled={busy} onClick={() => run(() => deleteCustomerAddress(item.id), 'Address deleted.')}>Remove</button>
            </article>)}
            <button className="account-primary" type="button" onClick={() => { setAddress(blankAddress); setEditingAddress(!editingAddress); }}>
              {editingAddress ? 'Close address form' : 'Add delivery address'}
            </button>
            {editingAddress && <form className="account-form" onSubmit={submitAddress}>
              <label>Recipient name<input value={address.recipient_name} onChange={(e) => setAddress({ ...address, recipient_name: e.target.value })} required /></label>
              <label>Phone<input value={address.phone} onChange={(e) => setAddress({ ...address, phone: e.target.value })} required /></label>
              <label>Address line 1<input value={address.address_line1} onChange={(e) => setAddress({ ...address, address_line1: e.target.value })} required /></label>
              <label>Apartment / unit (optional)<input value={address.address_line2} onChange={(e) => setAddress({ ...address, address_line2: e.target.value })} /></label>
              <label className="field-full">Additional delivery instructions<textarea rows="3" value={address.delivery_instructions} onChange={(e) => setAddress({ ...address, delivery_instructions: e.target.value })} placeholder="Landmark, gate code, directions or best time to deliver" /></label>
              <label>City<input value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} required /></label>
              <label>State<input value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })} required /></label>
              <label>Postal code<input value={address.postal_code} onChange={(e) => setAddress({ ...address, postal_code: e.target.value })} /></label>
              <label>Country<input value={address.country} onChange={(e) => setAddress({ ...address, country: e.target.value })} required /></label>
              <label className="account-checkbox"><input type="checkbox" checked={address.is_default} onChange={(e) => setAddress({ ...address, is_default: e.target.checked })} /> Set as default address</label>
              <button className="account-primary" disabled={busy}>{busy ? 'Saving...' : 'Save address'}</button>
            </form>}
          </>}

          {section === 'orders' && <>
            <h2>All orders</h2>
            <OrderTable orders={account.orders} onCancel={cancelOrder} busy={busy} />
          </>}

          {section === 'tracking' && <>
            <h2>Order and shipment tracking</h2>
            {account.orders.map((order) => <article className="account-record" key={order.id}>
              <strong><Link to={'/account/orders/' + order.id}>{order.order_number}</Link></strong>
              <p>Current order status: {orderStatusLabel(order.status)}</p>
              {(order.order_status_history || []).length > 0 && <ol className="order-history-timeline">{[...order.order_status_history].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).map((event)=><li key={event.id}><strong>{orderStatusLabel(event.to_status)}</strong><small>{new Date(event.created_at).toLocaleString()}</small>{event.note && <p>{event.note}</p>}</li>)}</ol>}
              {(order.shipments || []).map((shipment) => <div key={shipment.id}>
                <p>Shipment: {shipment.status.replaceAll('_', ' ')} · {shipment.carrier || 'Carrier pending'}</p>
                <p>Tracking code: {shipment.tracking_number || 'Not available'}</p>
                {shipment.estimated_delivery_at && <p>Estimated delivery: {date(shipment.estimated_delivery_at)}</p>}
                {shipment.tracking_url && <a href={shipment.tracking_url} target="_blank" rel="noreferrer">Open carrier tracking</a>}
                {(shipment.shipment_tracking_events || []).length > 0 && <ol className="order-history-timeline">{[...shipment.shipment_tracking_events].sort((a,b)=>new Date(a.event_at)-new Date(b.event_at)).map((event)=><li key={event.id}><strong>{event.status}</strong><p>{event.message}</p><small>{new Date(event.event_at).toLocaleString()}</small></li>)}</ol>}
              </div>)}
            </article>)}
            {!account.orders.length && <p>You do not have any orders to track yet.</p>}
          </>}

          {section === 'wishlist' && <>
            <h2>Saved products</h2>
            {account.wishlist.length ? <div className="account-products">{account.wishlist.map((item) => {
              const saved = item.products || {};
              const localProduct = getProducts().find((product) => String(product.slug || product.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')) === String(saved.slug));
              const availability = getProductAvailability({ ...saved, inventory: saved.inventory || [] });
              return <article key={item.id}>
                <Link to={'/product/' + saved.slug}><img src={imageFor(saved)} alt={saved.name || 'Saved product'} /><b>{saved.name}</b></Link>
                <strong>{money(saved.price)}</strong>
                <small className={availability === 'In stock' ? 'wishlist-stock-in' : 'wishlist-stock-out'}>{availability}</small>
                <button type="button" disabled={busy || !localProduct || availability === 'Out of stock'} onClick={() => run(async () => {
                  addToCart(localProduct, localProduct.sizes?.[0] || 'Large', localProduct.colors?.[0] || '#111111', 1);
                  await persistCustomerCart(readCart());
                }, 'Product moved to your cart.')}>Move to Cart</button>
                <button type="button" disabled={busy} onClick={() => run(() => removeCustomerWishlistItem(item.product_id), 'Product removed from your wishlist.')}>Remove</button>
              </article>;
            })}</div> : <p className="account-empty">Your wishlist is empty. <Link to="/shop">Browse products</Link></p>}
          </>}

          {section === 'reviews' && <>
            <h2>Review a purchased product</h2>
            <form className="account-form" onSubmit={submitReview}>
              <label className="field-full">Purchased item<select required value={review.orderItemId} onChange={(event) => {
                const item = eligibleReviewItems.find((entry) => entry.id === event.target.value);
                setReview({ ...review, orderItemId: item?.id || '', productId: item?.product_id || '' });
              }}><option value="">Select an item from an eligible order</option>{eligibleReviewItems.map((item) => <option key={item.id} value={item.id}>{item.product_name} — {item.order_number}</option>)}</select></label>
              <label>Rating<select value={review.rating} onChange={(event) => setReview({ ...review, rating: event.target.value })}><option value="5">5 — Excellent</option><option value="4">4 — Very good</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select></label>
              <label>Review title<input value={review.title} onChange={(event) => setReview({ ...review, title: event.target.value })} maxLength={120} /></label>
              <label className="field-full">Your review<textarea rows="5" required value={review.body} onChange={(event) => setReview({ ...review, body: event.target.value })} /></label>
              <button className="account-primary" disabled={busy || !eligibleReviewItems.length}>{busy ? 'Submitting...' : 'Submit review'}</button>
            </form>
            <h3>Your submitted reviews</h3>
            {account.reviews.map((item) => <article className="account-record" key={item.id}><strong>{item.products?.name || 'Product'} · {item.rating}/5</strong><p>{item.body}</p><small>Status: {item.status}</small></article>)}
            {!eligibleReviewItems.length && <p>You can review products after an order has been paid.</p>}
          </>}

          {section === 'support-requests' && <CustomerSupportCases />}

          {section === 'notifications' && <>
            <h2>Your notifications</h2>
            {account.notifications.map((item) => <article className="account-record" key={item.id}>
              <strong>{item.title}</strong><p>{item.message}</p><small>{date(item.created_at)} · {item.read_at ? 'Read' : 'Unread'}</small>
              {!item.read_at && <button type="button" disabled={busy} onClick={() => run(() => markCustomerNotificationRead(item.id), 'Notification marked as read.')}>Mark as read</button>}
            </article>)}
            {!account.notifications.length && <p>You have no notifications yet.</p>}
          </>}

          {section === 'vouchers' && <>
            <div className="account-overview-intro">
              <div>
                <span className="account-eyebrow">EXCLUSIVE SAVINGS</span>
                <h2>Available vouchers</h2>
                <p>View discount codes you can use when placing an order.</p>
              </div>
            </div>
            {account.coupons?.length ? <div className="account-vouchers">
              {account.coupons.map((coupon) => {
                const usedCount = (account.couponRedemptions || []).filter((redemption) => redemption.coupon_id === coupon.id).length;
                const remainingUses = Math.max(0, coupon.usage_per_customer - usedCount);
                const discount = coupon.discount_type === 'percentage'
                  ? coupon.discount_value + '% off'
                  : money(coupon.discount_value) + ' off';
                return <article className="account-voucher-card" key={coupon.id}>
                  <div>
                    <span className="account-eyebrow">SHOP.CO VOUCHER</span>
                    <strong className="account-voucher-discount">{discount}</strong>
                    <p>{coupon.description || 'Use this code at checkout to save on your order.'}</p>
                  </div>
                  <div className="account-voucher-code">
                    <code>{coupon.code}</code>
                    <button type="button" onClick={() => {
                      if (navigator.clipboard?.writeText) {
                        navigator.clipboard.writeText(coupon.code)
                          .then(() => setNotice('Voucher code copied.'))
                          .catch(() => setNotice('Copy failed. Please select and copy the voucher code.'));
                      } else {
                        setNotice('Please select and copy the voucher code.');
                      }
                    }}>Copy code</button>
                  </div>
                  <small>Minimum order: {money(coupon.minimum_order_amount || 0)}</small>
                  {coupon.maximum_discount_amount && <small>Maximum discount: {money(coupon.maximum_discount_amount)}</small>}
                  <small>{coupon.expires_at ? 'Expires ' + date(coupon.expires_at) : 'No expiry date'}</small>
                  <small>{remainingUses > 0 ? remainingUses + ' use(s) remaining for your account' : 'You have used this voucher the maximum number of times'}</small>
                </article>;
              })}
            </div> : <p className="account-empty">There are no active vouchers available right now. Please check again later.</p>}
          </>}
        </section>
      </div>
    </main>
  );
}

function OrderTable({ orders, onCancel, busy }) {
  if (!orders.length) return <p className="account-empty">No orders yet. <Link to="/shop">Start shopping</Link></p>;
  return <div className="account-table-wrap"><table><thead><tr><th>Order</th><th>Date</th><th>Total</th><th>Status</th><th>Details</th><th>Actions</th></tr></thead>
    <tbody>{orders.map((order) => <tr key={order.id}>
      <td><Link to={'/account/orders/' + order.id}>{order.order_number}</Link></td><td>{date(order.created_at)}</td><td>{money(order.total)}</td><td>{order.status.replaceAll('_', ' ')}</td><td><Link to={'/account/orders/' + order.id}>View details</Link></td>
      <td>{['pending_payment', 'paid', 'confirmed', 'processing'].includes(order.status)
        ? <button type="button" disabled={busy} onClick={() => onCancel(order)}>Request cancellation</button>
        : '—'}</td>
    </tr>)}</tbody></table></div>;
}
