import { Navigate, Route, Routes } from 'react-router-dom';
import StorefrontLayout from '../layouts/StorefrontLayout.jsx';
import Home from '../pages/storefront/Home.jsx';
import Shop from '../pages/storefront/Shop.jsx';
import ProductDetails from '../pages/storefront/ProductDetails.jsx';
import Cart from '../pages/storefront/Cart.jsx';
import Checkout from '../pages/storefront/Checkout.jsx';
import About from '../pages/storefront/About.jsx';
import Contact from '../pages/storefront/Contact.jsx';
import PaymentCallback from '../pages/storefront/PaymentCallback.jsx';
import Login from '../pages/auth/Login.jsx';
import Register from '../pages/auth/Register.jsx';
import ForgotPassword from '../pages/auth/ForgotPassword.jsx';
import ResetPassword from '../pages/auth/ResetPassword.jsx';
import AuthCallback from '../pages/auth/AuthCallback.jsx';
import AccountPage from '../pages/account/AccountPage.jsx';
import WishlistPage from '../pages/storefront/WishlistPage.jsx';
import SupportRequests from '../pages/account/SupportRequests.jsx';
import OrderDetails from '../pages/account/OrderDetails.jsx';
import AccountSecurity from '../pages/account/AccountSecurity.jsx';
import SupportPage from '../pages/support/SupportPage.jsx';
import { RequireAuth, RequireSupportStaff } from '../components/auth/RouteGuards.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/product/:productId" element={<ProductDetails />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/wishlist" element={<WishlistPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/account" element={<Navigate to="/account/profile" replace />} />
          <Route path="/account/profile" element={<AccountPage section="profile" />} />
          <Route path="/account/addresses" element={<AccountPage section="addresses" />} />
          <Route path="/account/orders" element={<AccountPage section="orders" />} />
          <Route path="/account/disputes" element={<AccountPage section="disputes" />} />
          <Route path="/account/orders/:orderId" element={<OrderDetails />} />
          <Route path="/account/security" element={<AccountSecurity />} />
          <Route path="/account/tracking" element={<AccountPage section="tracking" />} />
          <Route path="/account/wishlist" element={<AccountPage section="wishlist" />} />
          <Route path="/account/reviews" element={<AccountPage section="reviews" />} />
          <Route path="/account/notifications" element={<AccountPage section="notifications" />} />
          <Route path="/account/vouchers" element={<AccountPage section="vouchers" />} />
          <Route path="/account/support-requests" element={<SupportRequests />} />
        </Route>
        <Route element={<RequireSupportStaff />}>
          <Route path="/support" element={<SupportPage />} />
        </Route>
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/payment/callback" element={<PaymentCallback />} />
      </Route>

      {/* The standalone SHOP.CO Admin application owns all /admin routes. */}
      <Route path="/admin/*" element={<Navigate to="/" replace />} />

      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
