import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getListingDetail, saveListing, unsaveListing, createInquiry, apiErrorMessage } from '../services/api';
import { useAuth } from '../hooks/useAuth.jsx';
import Spinner from '../components/Spinner';
import VerificationBadge from '../components/VerificationBadge';
import StarRating from '../components/StarRating';
import StatusBadge from '../components/StatusBadge';
import ErrorBanner from '../components/ErrorBanner';
import SuccessBanner from '../components/SuccessBanner';

function fmt(n) { return Number(n).toLocaleString('en-IN'); }

function formatDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function ListingDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [imgIdx, setImgIdx] = useState(0);
  const [saved, setSaved] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [form, setForm] = useState({ message: '', required_quantity: '', preferred_date: '', offer_price: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setLoading(true);
    getListingDetail(id)
      .then((res) => {
        setData(res.data);
        setSaved(res.data.isSaved);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  async function toggleSave() {
    if (!user) return navigate('/login');
    setSaveLoading(true);
    try {
      if (saved) {
        await unsaveListing(id);
        setSaved(false);
      } else {
        await saveListing(id);
        setSaved(true);
      }
    } catch (e) {}
    setSaveLoading(false);
  }

  async function submitInquiry(e) {
    e.preventDefault();
    if (!user) return navigate('/login');
    setSubmitting(true);
    setError('');
    try {
      const res = await createInquiry({ listing_id: Number(id), ...form });
      setSuccess('Your proposal has been submitted! Proceeding to the negotiation deal room...');
      setInquiryOpen(false);
      if (res.data?.inquiry?.id) {
        setTimeout(() => navigate(`/inquiries/${res.data.inquiry.id}`), 900);
      }
    } catch (err) {
      setError(apiErrorMessage(err));
      setSubmitting(false);
    }
  }

  if (loading) return <div className="container-page py-16 flex justify-center"><Spinner /></div>;
  if (!data) return <div className="container-page py-16"><p className="text-gray-500">Listing not found.</p></div>;

  const { listing, farmer } = data;
  const images = listing.images || [];
  const market = listing.marketPriceInfo;

  return (
    <div className="container-page py-8">
      <SuccessBanner message={success} />

      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link to="/marketplace" className="hover:text-brand-600">Marketplace</Link>
        <span>/</span>
        <span className="text-gray-900 font-medium">{listing.crop_name}</span>
      </nav>

      <div className="grid lg:grid-cols-2 gap-10">
        {/* Image gallery */}
        <div>
          <div className="aspect-[4/3] bg-brand-50 rounded-2xl overflow-hidden border border-gray-100 shadow-inner">
            {images.length > 0 ? (
              <img src={images[imgIdx]?.image_url} alt={listing.crop_name} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-brand-300">
                <svg className="w-20 h-20 mb-2" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" />
                  <path d="M11 20v-5" />
                </svg>
                <span className="text-sm text-gray-400">Harvest Photo</span>
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  onClick={() => setImgIdx(i)}
                  className={`flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all ${
                    i === imgIdx ? 'border-brand-600 shadow-md scale-105' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img.image_url} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details Column */}
        <div className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="badge bg-brand-100 text-brand-800 font-bold">{listing.category}</span>
                {listing.farming_method && (
                  <span className="badge bg-emerald-100 text-emerald-800 font-semibold">{listing.farming_method}</span>
                )}
                {listing.certifications && (
                  <span className="badge bg-blue-100 text-blue-800 font-semibold">✓ {listing.certifications}</span>
                )}
              </div>
              <h1 className="text-3xl font-black text-gray-900">{listing.crop_name}</h1>
            </div>
            <StatusBadge status={listing.status} />
          </div>

          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-black text-brand-800">
              ₹{fmt(listing.expected_price)}
            </p>
            <span className="text-sm font-medium text-gray-500">{listing.price_unit}</span>
          </div>

          {/* Reference Market Price Comparison Box */}
          {market && (
            <div className="card p-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 flex items-center gap-1">
                  📊 Reference Market Intelligence
                </span>
                <span className="text-[10px] text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                  {market.dataSource}
                </span>
              </div>
              <div className="text-xs text-gray-700">
                Prevailing Mandi Range: <span className="font-bold text-gray-900">₹{fmt(market.minPrice)} - ₹{fmt(market.maxPrice)} {market.unit}</span> ({market.market}, {market.state})
              </div>
              {market.position && (
                <div className="mt-1.5">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                    market.position === 'WITHIN_RANGE'
                      ? 'bg-emerald-100 text-emerald-800'
                      : market.position === 'BELOW_RANGE'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}>
                    {market.message}
                  </span>
                </div>
              )}
              <p className="text-[10px] text-gray-500 italic mt-1.5">
                ⚠️ {market.disclaimer}
              </p>
            </div>
          )}

          {/* Key Attributes Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'Available Volume', value: `${listing.quantity} ${listing.unit}` },
              { label: 'Quality Grade', value: listing.quality_grade },
              { label: 'District / State', value: `${listing.district || listing.location}, ${listing.state || 'India'}` },
              { label: 'Harvest Timeline', value: formatDate(listing.harvest_date) || 'Fresh / In Stock' },
            ].map(({ label, value }) => (
              <div key={label} className="card p-3 bg-gray-50 border border-gray-100">
                <p className="text-[11px] text-gray-500">{label}</p>
                <p className="font-bold text-gray-900 text-xs mt-0.5">{value}</p>
              </div>
            ))}
          </div>

          {listing.description && (
            <div className="card p-4 bg-white border border-gray-200">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">Produce &amp; Packaging Notes</p>
              <p className="text-gray-700 text-sm leading-relaxed">{listing.description}</p>
            </div>
          )}

          {/* Farmer Profile Card */}
          <div className="card p-4 border border-gray-200 bg-white flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-full bg-brand-100 text-brand-800 flex items-center justify-center font-black text-lg flex-shrink-0">
                {farmer.full_name?.[0]?.toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link to={`/farmers/${farmer.id}`} className="font-bold text-gray-900 hover:text-brand-700 truncate">
                    {farmer.full_name}
                  </Link>
                  <VerificationBadge status={farmer.verification_status} />
                </div>
                <p className="text-xs text-gray-500 truncate">
                  {farmer.farm_name ? `${farmer.farm_name} • ` : ''}{farmer.location || 'Local Farm'}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <StarRating rating={farmer.rating?.average} />
                  <span className="text-[11px] text-gray-500 font-medium">
                    ({farmer.rating?.count || 0} reviews)
                  </span>
                  {farmer.completedTradesCount > 0 && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded">
                      {farmer.completedTradesCount} Trades Done
                    </span>
                  )}
                </div>
              </div>
            </div>
            <Link to={`/farmers/${farmer.id}`} className="btn-secondary btn-sm flex-shrink-0">
              View Profile
            </Link>
          </div>

          <ErrorBanner message={error} />

          {/* Actions */}
          {listing.status === 'ACTIVE' && (
            <div className="flex flex-col sm:flex-row gap-3 mt-1">
              {user?.role === 'BUYER' && (
                <button onClick={() => setInquiryOpen(true)} className="btn-primary flex-1 py-3 font-bold shadow-md">
                  🤝 Inquire &amp; Propose Structured Offer
                </button>
              )}
              {!user && (
                <Link to="/login" className="btn-primary flex-1 py-3 text-center font-bold">
                  Log in to Contact Producer
                </Link>
              )}
              {user?.role === 'BUYER' && (
                <button onClick={toggleSave} disabled={saveLoading} className="btn-secondary">
                  {saved ? '♥ Saved' : '♡ Save'}
                </button>
              )}
            </div>
          )}

          <p className="text-xs text-gray-400">
            Listed {new Date(listing.created_at).toLocaleDateString('en-IN')} • {listing.views} buyer views
          </p>
        </div>
      </div>

      {/* Structured Proposal / Inquiry Modal */}
      {inquiryOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-4">
          <div className="card w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-lg font-black text-gray-900">Contact &amp; Make Offer</h2>
                <p className="text-xs text-gray-500">For {listing.crop_name} by {farmer.full_name}</p>
              </div>
              <button onClick={() => setInquiryOpen(false)} className="p-1 text-gray-400 hover:text-gray-700 rounded-full">
                ✕
              </button>
            </div>

            <ErrorBanner message={error} />

            <form onSubmit={submitInquiry} className="space-y-4">
              <div>
                <label className="label">Initial Message <span className="text-red-500">*</span></label>
                <textarea
                  required
                  rows={3}
                  className="input"
                  placeholder="Hello, I am interested in procuring this batch. Can we discuss delivery and quality inspection?"
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Required Volume</label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    className="input"
                    placeholder={`e.g. 10 (${listing.unit})`}
                    value={form.required_quantity}
                    onChange={(e) => setForm({ ...form, required_quantity: e.target.value })}
                  />
                </div>
                <div>
                  <label className="label">Offer Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="input"
                    placeholder={`Expected: ₹${listing.expected_price}`}
                    value={form.offer_price}
                    onChange={(e) => setForm({ ...form, offer_price: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="label">Preferred Delivery / Pickup Date</label>
                <input
                  type="date"
                  className="input"
                  value={form.preferred_date}
                  onChange={(e) => setForm({ ...form, preferred_date: e.target.value })}
                />
              </div>

              <div className="flex gap-3 pt-3">
                <button type="submit" disabled={submitting} className="btn-primary flex-1 font-bold py-2.5">
                  {submitting ? 'Sending Proposal...' : 'Send Proposal & Open Deal Room'}
                </button>
                <button type="button" onClick={() => setInquiryOpen(false)} className="btn-ghost">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
