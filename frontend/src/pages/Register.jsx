import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { apiErrorMessage } from '../services/api';
import ErrorBanner from '../components/ErrorBanner';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('FARMER');
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({ ...form, role });
      navigate(role === 'FARMER' ? '/farmer/dashboard' : '/buyer/dashboard');
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[80vh] flex items-center justify-center bg-brand-50 py-12 px-4">
      <div className="card w-full max-w-md p-8">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex items-center gap-2 font-extrabold text-xl text-brand-800">
            <svg className="w-7 h-7 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" /><path d="M11 20v-5" /></svg>
            FarmLink
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 mt-4">Create your account</h1>
          <p className="text-sm text-gray-500 mt-1">Join as a farmer or a buyer — it's free</p>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-5">
          <button type="button" onClick={() => setRole('FARMER')} className={`rounded-xl border-2 p-4 text-center transition ${role === 'FARMER' ? 'border-brand-600 bg-brand-50' : 'border-gray-200'}`}>
            <p className="font-semibold text-gray-900">I'm a Farmer</p>
            <p className="text-xs text-gray-500 mt-1">I want to sell crops</p>
          </button>
          <button type="button" onClick={() => setRole('BUYER')} className={`rounded-xl border-2 p-4 text-center transition ${role === 'BUYER' ? 'border-brand-600 bg-brand-50' : 'border-gray-200'}`}>
            <p className="font-semibold text-gray-900">I'm a Buyer</p>
            <p className="text-xs text-gray-500 mt-1">I want to source crops</p>
          </button>
        </div>

        <ErrorBanner message={error} />
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Full name</label>
            <input required className="input" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Your full name" />
          </div>
          <div>
            <label className="label">Email address</label>
            <input type="email" required className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
          </div>
          <div>
            <label className="label">Password</label>
            <input type="password" required minLength={6} className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 6 characters" />
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full">{loading ? 'Creating account...' : `Create ${role === 'FARMER' ? 'Farmer' : 'Buyer'} Account`}</button>
        </form>
        <p className="text-center text-sm text-gray-500 mt-6">
          Already have an account? <Link to="/login" className="text-brand-600 font-medium hover:underline">Log in</Link>
        </p>
      </div>
    </div>
  );
}
