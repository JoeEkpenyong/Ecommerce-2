import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { readCart } from '../../data/products.js';
import { fetchPublishedHomepageContent } from '../../services/databaseService.js';

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.2 4.2" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M9.375 20.25C9.375 20.6208 9.26503 20.9834 9.059 21.2917C8.85298 21.6 8.56014 21.8404 8.21753 21.9823C7.87492 22.1242 7.49792 22.1613 7.1342 22.089C6.77049 22.0166 6.4364 21.838 6.17417 21.5758C5.91195 21.3136 5.73337 20.9795 5.66103 20.6158C5.58868 20.2521 5.62581 19.8751 5.76773 19.5325C5.90964 19.1899 6.14996 18.897 6.45831 18.691C6.76665 18.485 7.12916 18.375 7.5 18.375C7.99728 18.375 8.47419 18.5725 8.82582 18.9242C9.17745 19.2758 9.375 19.7527 9.375 20.25ZM17.25 18.375C16.8792 18.375 16.5166 18.485 16.2083 18.691C15.9 18.897 15.6596 19.1899 15.5177 19.5325C15.3758 19.8751 15.3387 20.2521 15.411 20.6158C15.4834 20.9795 15.662 21.3136 15.9242 21.5758C16.1864 21.838 16.5205 22.0166 16.8842 22.089C17.2479 22.1613 17.6249 22.1242 17.9675 21.9823C18.3101 21.8404 18.603 21.6 18.809 21.2917C19.015 20.9834 19.125 20.6208 19.125 20.25C19.125 19.7527 18.9275 19.2758 18.5758 18.9242C18.2242 18.5725 17.7473 18.375 17.25 18.375ZM22.0753 7.08094L19.5169 15.3966C19.3535 15.9343 19.0211 16.4051 18.569 16.739C18.1169 17.0729 17.5692 17.2521 17.0072 17.25H7.77469C7.2046 17.2482 6.65046 17.0616 6.1953 16.7183C5.74015 16.3751 5.40848 15.8936 5.25 15.3459L2.04469 4.125H1.125C0.826631 4.125 0.540483 4.00647 0.329505 3.7955C0.118526 3.58452 0 3.29837 0 3C0 2.70163 0.118526 2.41548 0.329505 2.2045C0.540483 1.99353 0.826631 1.875 1.125 1.875H2.32687C2.73407 1.87626 3.12988 2.00951 3.45493 2.25478C3.77998 2.50004 4.01674 2.84409 4.12969 3.23531L4.81312 5.625H21C21.1761 5.62499 21.3497 5.6663 21.5069 5.74561C21.664 5.82492 21.8004 5.94001 21.905 6.08164C22.0096 6.22326 22.0795 6.38746 22.1091 6.56102C22.1387 6.73458 22.1271 6.91266 22.0753 7.08094ZM19.4766 7.875H5.45531L7.41375 14.7281C7.43617 14.8065 7.48354 14.8755 7.54867 14.9245C7.6138 14.9736 7.69315 15.0001 7.77469 15H17.0072C17.0875 15.0002 17.1656 14.9746 17.2303 14.927C17.2949 14.8794 17.3426 14.8123 17.3662 14.7356L19.4766 7.875Z"
        fill="black"
      />
    </svg>
  );
}

function WishlistIcon() {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 21 21"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M10.5 18.25L3.25 11.2C-0.65 7.3 5.05 0.9 10.5 6.1C15.95 0.9 21.65 7.3 17.75 11.2L10.5 18.25Z"
        stroke="black"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AccountIcon() {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 21 21"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M10.125 0C8.12247 0 6.1649 0.593821 4.49986 1.70637C2.83481 2.81892 1.53706 4.40023 0.770724 6.25033C0.00438702 8.10043 -0.196122 10.1362 0.194554 12.1003C0.585229 14.0643 1.54954 15.8685 2.96555 17.2845C4.38156 18.7005 6.18566 19.6648 8.14971 20.0555C10.1138 20.4461 12.1496 20.2456 13.9997 19.4793C15.8498 18.7129 17.4311 17.4152 18.5436 15.7501C19.6562 14.0851 20.25 12.1275 20.25 10.125C20.247 7.4406 19.1793 4.86699 17.2812 2.96883C15.383 1.07067 12.8094 0.00297771 10.125 0ZM5.58469 16.5534C6.10695 15.8393 6.79028 15.2585 7.57918 14.8581C8.36808 14.4577 9.24031 14.249 10.125 14.249C11.0097 14.249 11.8819 14.4577 12.6708 14.8581C13.4597 15.2585 14.1431 15.8393 14.6653 16.5534C13.3384 17.4945 11.7518 18 10.125 18C8.49823 18 6.91165 17.4945 5.58469 16.5534ZM7.5 9.375C7.5 8.85582 7.65396 8.34831 7.9424 7.91663C8.23083 7.48495 8.6408 7.1485 9.12046 6.94982C9.60012 6.75114 10.1279 6.69915 10.6371 6.80044C11.1463 6.90172 11.614 7.15173 11.9812 7.51884C12.3483 7.88596 12.5983 8.35369 12.6996 8.86289C12.8009 9.37209 12.7489 9.89989 12.5502 10.3795C12.3515 10.8592 12.0151 11.2692 11.5834 11.5576C11.1517 11.846 10.6442 12 10.125 12C9.42881 12 8.76113 11.7234 8.26885 11.2312C7.77657 10.7389 7.5 10.0712 7.5 9.375ZM16.3125 14.9944C15.5833 14.0669 14.6539 13.3164 13.5938 12.7987C14.2694 12.1146 14.7276 11.2458 14.9108 10.3019C15.0939 9.35788 14.9938 8.38083 14.623 7.49361C14.2523 6.6064 13.6274 5.84864 12.827 5.31568C12.0267 4.78271 11.0866 4.49834 10.125 4.49834C9.16343 4.49834 8.22333 4.78271 7.42297 5.31568C6.62262 5.84864 5.99775 6.6064 5.62698 7.49361C5.25621 8.38083 5.1561 9.35788 5.33924 10.3019C5.52239 11.2458 5.98061 12.1146 6.65625 12.7987C5.5961 13.3164 4.66668 14.0669 3.9375 14.9944C3.02161 13.8333 2.45114 12.4379 2.2914 10.9677C2.13165 9.49754 2.3891 8.01211 3.03425 6.68144C3.67941 5.35078 4.6862 4.22866 5.93939 3.44355C7.19257 2.65843 8.6415 2.24203 10.1203 2.24203C11.5991 2.24203 13.0481 2.65843 14.3012 3.44355C15.5544 4.22866 16.5612 5.35078 17.2064 6.68144C17.8515 8.01211 18.109 9.49754 17.9492 10.9677C17.7895 12.4379 17.219 13.8333 16.3031 14.9944H16.3125Z"
        fill="black"
      />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg viewBox="0 0 12 8" aria-hidden="true">
      <path d="m1 1 5 5 5-5" />
    </svg>
  );
}

export default function Header() {
  const [homepageContent, setHomepageContent] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);
  const [accountMenuError, setAccountMenuError] = useState('');
  const [announcementVisible, setAnnouncementVisible] = useState(true);
  const [cartCount, setCartCount] = useState(() =>
    readCart().reduce((total, item) => total + (Number(item.quantity) || 0), 0),
  );

  useEffect(() => {
    const updateCartCount = () => {
      setCartCount(
        readCart().reduce((total, item) => total + (Number(item.quantity) || 0), 0),
      );
    };

    window.addEventListener('shopco-cart-updated', updateCartCount);
    window.addEventListener('storage', updateCartCount);

    return () => {
      window.removeEventListener('shopco-cart-updated', updateCartCount);
      window.removeEventListener('storage', updateCartCount);
    };
  }, []);
  useEffect(() => {
    fetchPublishedHomepageContent().then(setHomepageContent).catch(() => setHomepageContent(null));
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;

    const handleOutsideClick = (event) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };

    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen]);

  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const storeContent = homepageContent?.store || {};
  const navigationItems = Array.isArray(storeContent.navigation) && storeContent.navigation.length
    ? storeContent.navigation
    : [
      { label: 'Shop', url: '/shop' },
      { label: 'On Sale', url: '/shop?sort=discount' },
      { label: 'New Arrivals', url: '/#new-arrivals' },
      { label: 'Brands', url: '/#brands' },
    ];
  const categoryItems = Array.isArray(storeContent.categories) ? storeContent.categories : [
    { label: 'Casual', url: '/shop?category=casual' },
    { label: 'Formal', url: '/shop?category=formal' },
    { label: 'Party', url: '/shop?category=party' },
    { label: 'Gym', url: '/shop?category=gym' },
  ];

  const closeMenu = () => {
    setMenuOpen(false);
    setShopOpen(false);
    setSearchOpen(false);
    setAccountMenuOpen(false);
  };

  const handleSignOut = async () => {
    setAccountMenuError('');
    try {
      await signOut();
      closeMenu();
      navigate('/');
    } catch (error) {
      setAccountMenuError(error.message || 'We could not sign you out. Please try again.');
    }
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const query = event.currentTarget.elements.search.value.trim();
    if (query) {
      navigate(`/shop?search=${encodeURIComponent(query)}`);
      setSearchOpen(false);
    }
  };

  return (
    <>
      {announcementVisible && (
        <div className="announcement-bar">
          <p>{storeContent.announcement_text || 'Sign up and get 20% off to your first order.'}</p>
          <Link to={storeContent.announcement_link_url || '/register'}>{storeContent.announcement_link_label || 'Sign Up Now'}</Link>
          <button className="announcement-close" aria-label="Dismiss announcement" onClick={() => setAnnouncementVisible(false)}>×</button>
        </div>
      )}

      <header className="site-header">
        <div className="header-inner">
          <button className="icon-button menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            <span></span><span></span><span></span>
          </button>

          <Link className="brand-logo" to="/" onClick={closeMenu}>{storeContent.logo_url ? <img src={storeContent.logo_url} alt={storeContent.logo_text || 'SHOP.CO'} /> : storeContent.logo_text || 'SHOP.CO'}</Link>

          <nav className={`main-navigation ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
            {navigationItems.map((item) => item.label?.toLowerCase() === 'shop' ? (
              <div className={`shop-navigation-item ${shopOpen ? 'shop-open' : ''}`} key={item.label}>
                <button className="shop-dropdown-trigger" type="button" aria-expanded={shopOpen} onClick={() => setShopOpen(!shopOpen)}>
                  {item.label} <ChevronDownIcon />
                </button>
                <div className={`shop-dropdown-menu ${shopOpen ? 'is-open' : ''}`}>
                  <Link to={item.url || '/shop'} onClick={closeMenu}>All Products</Link>
                  {categoryItems.map((category) => <Link key={category.label} to={category.url || '/shop'} onClick={closeMenu}>{category.label}</Link>)}
                </div>
              </div>
            ) : <Link key={item.label} to={item.url || '/shop'} onClick={closeMenu}>{item.label}</Link>)}
          </nav>

          <form className={`header-search ${searchOpen ? 'search-open' : ''}`} onSubmit={submitSearch}>
            <button className="search-submit-icon" type="submit" aria-label="Search products"><SearchIcon /></button>
            <input name="search" type="search" placeholder={storeContent.search_placeholder || "Search for products..."} aria-label="Search products" />
          </form>

          <div className="header-actions">
            <button className="icon-button mobile-search-toggle" type="button" aria-label="Toggle search" aria-expanded={searchOpen} onClick={() => setSearchOpen(!searchOpen)}>
              <SearchIcon />
            </button>
            <Link className="icon-button wishlist-link" to="/wishlist" aria-label="View wishlist" title="Wishlist"><WishlistIcon /></Link>
            <Link className="icon-button cart-link" to="/cart" aria-label={`Shopping cart, ${cartCount} items`}>
              <CartIcon />
              <span className="cart-count-badge" aria-hidden="true">{cartCount > 99 ? "99+" : cartCount}</span>
            </Link>
            <div className="account-menu-wrap" ref={accountMenuRef}>
              <button
                className="icon-button account-link"
                type="button"
                aria-label={user ? "Open your account menu" : "Open sign-in menu"}
                aria-expanded={accountMenuOpen}
                aria-controls="customer-account-menu"
                onClick={() => setAccountMenuOpen((open) => !open)}
              >
                <AccountIcon />
              </button>
              {accountMenuOpen && (
                <div className="account-dropdown" id="customer-account-menu">
                  {user ? (
                    <>
                      <div className="account-dropdown-heading">
                        <strong>{user.user_metadata?.full_name || user.email?.split('@')[0] || 'SHOP.CO customer'}</strong>
                        <span>{user.email}</span>
                      </div>
                      <div className="account-dropdown-links">
                        <Link to="/account" onClick={closeMenu}>My Account</Link>
                        <Link to="/account/orders" onClick={closeMenu}>My Orders</Link>
                        <Link to="/account/notifications" onClick={closeMenu}>Inbox</Link>
                        <Link to="/wishlist" onClick={closeMenu}>Wishlist</Link>
                        <Link to="/account/vouchers" onClick={closeMenu}>Voucher</Link>
                      </div>
                      {accountMenuError && <p className="account-dropdown-error" role="alert">{accountMenuError}</p>}
                      <button className="account-dropdown-signout" type="button" onClick={handleSignOut}>Log Out</button>
                    </>
                  ) : (
                    <>
                      <div className="account-dropdown-heading">
                        <strong>Welcome to SHOP.CO</strong>
                        <span>Sign in to manage your account and orders.</span>
                      </div>
                      <div className="account-dropdown-auth">
                        <Link to="/login" onClick={closeMenu}>Sign In</Link>
                        <Link to="/register" onClick={closeMenu}>Create Account</Link>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
