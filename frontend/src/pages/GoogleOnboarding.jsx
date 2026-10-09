import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { googleComplete, apiErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';
import ErrorBanner from '../components/ErrorBanner';

function dashboardPathFor(role) {
  if (role === 'FARMER') return '/farmer/dashboard';
  if (role === 'BUYER') return '/buyer/dashboard';
  return '/admin/dashboard';
}

export default function GoogleOnboarding() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const [role, setRole] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const data = location.state;
  const onboardingToken = data?.onboarding_token;

  async function handleComplete() {
    if (!role || !onboardingToken) return;
    setError('');
    setLoading(true);
    try {
      const res = await googleComplete(onboardingToken, role);
      await setSession(res.data.token, res.data.user);
      navigate(dashboardPathFor(res.data.user.role));
    } catch (err) {
      setError(apiErrorMessage(err));
      setLoading(false);
    }
  }

  if (!onboardingToken) {
    return (
      <div className="min-h-[80vh] flex items-center justify-center bg-brand-50 py-12 px-4">
        <div className="card w-full max-w-md p-8 text-center">
          <h1 className="text-xl font-bold text-gray-900 mb-2">Session expired</h1>
          <p className="text-sm text-gray-500 mb-4">Please sign in with Google again to continue.</p>
          <Link to="/login" className="btn-primary inline-block">Back to Login</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center bg-brand-50 py-12 px-4">
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2 font-extrabold text-xl text-brand-800">
            <svg className="w-7 h-7 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" /><path d="M11 20v-5" /></svg>
            FarmLink
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-4">Welcome to FarmLink</h1>
          <p className="text-sm text-gray-500 mt-1">
            Signed in as <span className="font-semibold text-gray-700">{data.email}</span>
          </p>
          <p className="text-sm text-gray-600 mt-3 font-medium">How will you use FarmLink?</p>
        </div>

        <ErrorBanner message={error} />

        <div className="grid grid-cols-2 gap-3 mb-5">
          <button
            type="button"
            onClick={() => setRole('FARMER')}
            className={`rounded-xl border-2 p-4 text-center transition ${role === 'FARMER' ? 'border-brand-600 bg-brand-50' : 'border-gray-200 hover:border-brand-300'}`}
          >
            <span className="text-2xl block mb-1">🌾</span>
            <p className="font-semibold text-gray-900">I'm a Farmer</p>
            <p className="text-xs text-gray-500 mt-1">I want to sell crops</p>
          </button>
          <button
            type="button"
            onClick={() => setRole('BUYER')}
            className={`rounded-xl border-2 p-4 text-center transition ${role === 'BUYER' ? 'border-brand-600 bg-brand-50' : 'border-gray-200 hover:border-brand-300'}`}
          >
            <span className="text-2xl block mb-1">🛒</span>
            <p className="font-semibold text-gray-900">I'm a Buyer</p>
            <p className="text-xs text-gray-500 mt-1">I want to source crops</p>
          </button>
        </div>

        <button
          onClick={handleComplete}
          disabled={!role || loading}
          className="btn-primary w-full disabled:opacity-50"
        >
          {loading ? 'Creating account...' : role ? `Continue as ${role === 'FARMER' ? 'Farmer' : 'Buyer'}` : 'Select a role to continue'}
        </button>

        <p className="text-center text-xs text-gray-400 mt-4">
          Your role choice determines your dashboard. You can complete your profile later.
        </p>
      </div>
    </div>
  );
}
