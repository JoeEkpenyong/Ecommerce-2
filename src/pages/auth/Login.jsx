import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { loginCustomer, friendlyAuthError } from '../../services/authService.js';
import { useAuth } from '../../context/AuthContext.jsx';

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { setCustomerSession } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(location.state?.notice || '');
  const [messageType, setMessageType] = useState(location.state?.notice ? 'success' : 'error');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage('');
    setMessageType('error');
    setLoading(true);

    try {
      const { data, error } = await loginCustomer({ email, password });
      if (error) throw error;
      setCustomerSession(data.session);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (error) {
      setMessage(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout eyebrow="WELCOME BACK" title="Log in to your account" description="Enter your details below to continue shopping.">
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-field">
          <label htmlFor="login-email">Email address</label>
          <input id="login-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
        </div>
        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="login-password">Password</label>
            <Link className="auth-text-button" to="/forgot-password">Forgot password?</Link>
          </div>
          <div className="auth-password-wrap">
            <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
            <button className="auth-show-password" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
          </div>
        </div>
        {message && <p className={`auth-feedback ${messageType === 'success' ? 'is-success' : ''}`} role={messageType === 'success' ? 'status' : 'alert'}>{message}</p>}
        <button className="auth-submit" type="submit" disabled={loading}>{loading ? 'Logging in...' : 'Log in'}</button>
      </form>
      <p className="auth-switch">Don't have an account? <Link to="/register">Sign up</Link></p>
      <Link className="auth-back-link" to="/">← Back to shopping</Link>
    </AuthLayout>
  );
}
