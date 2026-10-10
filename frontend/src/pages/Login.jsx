import { useCallback, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { apiErrorMessage } from '../services/api';
import ErrorBanner from '../components/ErrorBanner';
import GoogleLoginButton from '../components/GoogleLoginButton';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form.email, form.password);
      const dest = location.state?.from?.pathname;
      if (dest) navigate(dest);
      else if (user.role === 'FARMER') navigate('/farmer/dashboard');
      else if (user.role === 'BUYER') navigate('/buyer/dashboard');
      else navigate('/admin/dashboard');
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  const handleNeedsOnboarding = useCallback((data) => {
    navigate('/auth/google/onboarding', { state: data });
  }, [navigate]);

  return (
    <div className="min-h-[80vh] flex items-center justify-center bg-brand-50 py-12 px-4">
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2 font-extrabold text-xl text-brand-800">
            <svg className="w-7 h-7 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" /><path d="M11 20v-5" /></svg>
            FarmLink
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-4">Welcome back</h1>
          <p className="text-sm text-gray-500 mt-1">Log in to your FarmLink account</p>
        </div>

        <div className="mb-5">
          <GoogleLoginButton onNeedsOnboarding={handleNeedsOnboarding} />
          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 border-t border-gray-200" />
            <span className="text-xs text-gray-400">or log in with email</span>
            <div className="flex-1 border-t border-gray-200" />
          </div>
        </div>

        <ErrorBanner message={error} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Email address</label>
            <input type="email" required className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
          </div>
          <div>
            <label className="label">Password</label>
            <input type="password" required className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Logging in...' : 'Log in'}</button>
        </form>
        <p className="text-center text-sm text-gray-500 mt-6">
          Don't have an account? <Link to="/register" className="text-brand-600 font-medium hover:underline">Sign up</Link>
        </p>
        <p className="text-center text-xs text-gray-400 mt-2">
          If you registered with Google, continue with Google sign-in.
        </p>
        {!import.meta.env.DEV && (
          <p className="text-center text-xs text-gray-400 mt-2">
            Local demo accounts are not provisioned in production. Sign up or use an account registered on this site.
          </p>
        )}
        {import.meta.env.DEV && (
          <div className="mt-6 pt-6 border-t border-gray-100 text-xs text-gray-400 text-center">
            Local demo accounts: farmer1@farmlink.demo / buyer1@farmlink.demo / admin@farmlink.demo — password: Password123
          </div>
        )}
      </div>
    </div>
  );
}
