import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from '../components/common/Header.jsx';
import Footer from '../components/common/Footer.jsx';

export default function StorefrontLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  const isCartPage = pathname === '/cart';
  const isCheckoutPage = pathname === '/checkout';
  const hideHeaderAndFooter = isCheckoutPage;

  return (
    <>
      {!hideHeaderAndFooter && <Header />}
      <main><Outlet /></main>
      {!hideHeaderAndFooter && <Footer />}
    </>
  );
}
