import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getRequirement, createInquiryFromRequirement, apiErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';
import Spinner from '../components/Spinner';
import VerificationBadge from '../components/VerificationBadge';
import ErrorBanner from '../components/ErrorBanner';
import SuccessBanner from '../components/SuccessBanner';

export default function RequirementDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [offerOpen, setOfferOpen] = useState(false);
  const [form, setForm] = useState({ message: '', offer_price: '', preferred_date: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    getRequirement(id).then((r) => setData(r.data)).catch(() => {}).finally(() => setLoading(false));
  }, [id]);

  async function submitOffer(e) {
    e.preventDefault();
    if (!user) return navigate('/login');
    setSubmitting(true);
    setError('');
    try {
      await createInquiryFromRequirement({ requirement_id: Number(id), ...form });
      setSuccess('Your offer has been sent to the buyer!');
      setOfferOpen(false);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <div className="container-page py-16 flex justify-center"><Spinner /></div>;
  if (!data) return <div className="container-page py-16"><p className="text-gray-500">Requirement not found.</p></div>;

  const { requirement } = data;

  return (
    <div className="container-page py-8 max-w-3xl">
      <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link to="/requirements" className="hover:text-brand-600">Buyer Requirements</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">{requirement.crop_name}</span>
      </nav>

      <SuccessBanner message={success} />
      <ErrorBanner message={error} />

      <div className="card p-6 md:p-8">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Need: {requirement.crop_name}</h1>
            <span className="badge bg-brand-100 text-brand-700 mt-1">{requirement.category}</span>
          </div>
          <span className={`badge ${requirement.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{requirement.status}</span>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-xs text-gray-500">Quantity needed</p>
            <p className="font-semibold text-gray-900">{requirement.quantity} {requirement.unit}</p>
          </div>
          {requirement.quality_grade && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-500">Quality</p>
              <p className="font-semibold text-gray-900">{requirement.quality_grade}</p>
            </div>
          )}
          {requirement.max_price && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-500">Max price</p>
              <p className="font-semibold text-brand-700">₹{Number(requirement.max_price).toLocaleString('en-IN')} <span className="text-xs font-normal text-gray-500">{requirement.price_unit}</span></p>
            </div>
          )}
          {requirement.preferred_location && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-500">Preferred location</p>
              <p className="font-semibold text-gray-900">{requirement.preferred_location}</p>
            </div>
          )}
          {requirement.required_by_date && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-500">Required by</p>
              <p className="font-semibold text-gray-900">{new Date(requirement.required_by_date).toLocaleDateString('en-IN')}</p>
            </div>
          )}
        </div>

        {requirement.description && (
          <div className="mb-6">
            <p className="text-sm font-medium text-gray-700 mb-1">Additional details</p>
            <p className="text-gray-600 text-sm leading-relaxed">{requirement.description}</p>
          </div>
        )}

        {/* Buyer info */}
        <div className="border-t border-gray-100 pt-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold">
            {requirement.buyer_name?.[0]?.toUpperCase()}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-gray-900">{requirement.buyer_name}</span>
              <VerificationBadge status={requirement.buyer_verification} size="sm" />
            </div>
            {requirement.business_name && <p className="text-xs text-gray-500">{requirement.business_name}</p>}
          </div>
        </div>
      </div>

      {requirement.status === 'ACTIVE' && (
        <div className="mt-6">
          {user?.role === 'FARMER' && (
            <button onClick={() => setOfferOpen(true)} className="btn-primary w-full sm:w-auto">
              I Can Supply This — Send Offer
            </button>
          )}
          {!user && (
            <Link to="/login" className="btn-primary w-full sm:w-auto">Log in as a Farmer to Respond</Link>
          )}
        </div>
      )}

      {offerOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="card w-full max-w-lg p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Send Your Offer to Buyer</h2>
            <form onSubmit={submitOffer} className="space-y-4">
              <div>
                <label className="label">Your message <span className="text-red-500">*</span></label>
                <textarea required rows={3} className="input" placeholder="Hello, I can supply this produce..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Your price (₹)</label>
                  <input type="number" min="0" className="input" placeholder="Offer price" value={form.offer_price} onChange={(e) => setForm({ ...form, offer_price: e.target.value })} />
                </div>
                <div>
                  <label className="label">Available from</label>
                  <input type="date" className="input" value={form.preferred_date} onChange={(e) => setForm({ ...form, preferred_date: e.target.value })} />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="submit" disabled={submitting} className="btn-primary flex-1">{submitting ? 'Sending...' : 'Send Offer'}</button>
                <button type="button" onClick={() => setOfferOpen(false)} className="btn-ghost">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
