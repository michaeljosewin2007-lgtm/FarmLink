import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getListingDetail, updateListing, deleteCropImage, getMarketIntelligence, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import ErrorBanner from '../../components/ErrorBanner';

const CATEGORIES = ['Grains', 'Vegetables', 'Fruits', 'Oilseeds', 'Pulses', 'Spices', 'Plantation', 'Other'];
const UNITS = ['quintal', 'tonne', 'kg', 'bag (50kg)', 'box', 'dozen', 'piece'];
const QUALITIES = ['Grade A (Premium)', 'Grade B (Standard)', 'Grade C (Fair Average)', 'Export Quality', 'Organic Certified'];
const FARMING_METHODS = [
  'Conventional Farming',
  'Natural / Organic Farming',
  'Zero Budget Natural Farming (ZBNF)',
  'Vedic / Biodynamic Farming',
  'Hydroponic / Protected Cultivation',
  'Integrated Pest Management (IPM)'
];

const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Gujarat', 'Haryana',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab',
  'Rajasthan', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'West Bengal', 'Other'
];

export default function FarmerEditListing() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [existingImages, setExistingImages] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [marketInfo, setMarketInfo] = useState(null);

  useEffect(() => {
    getListingDetail(id)
      .then((r) => {
        const l = r.data.listing;
        setForm({
          crop_name: l.crop_name,
          category: l.category || 'Grains',
          quantity: String(l.quantity),
          unit: l.unit || 'quintal',
          quality_grade: l.quality_grade || 'Grade A (Premium)',
          expected_price: String(l.expected_price),
          price_unit: l.price_unit || 'per quintal',
          farming_method: l.farming_method || 'Conventional Farming',
          certifications: l.certifications || '',
          location: l.location,
          district: l.district || '',
          state: l.state || 'Tamil Nadu',
          harvest_date: l.harvest_date || '',
          available_from_date: l.available_from_date || '',
          description: l.description || '',
        });
        setExistingImages(l.images || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  function set(key, val) { setForm((f) => ({ ...f, [key]: val })); }

  useEffect(() => {
    if (!form?.crop_name || form.crop_name.trim().length < 2) return;
    const timer = setTimeout(() => {
      getMarketIntelligence({
        crop: form.crop_name.trim(),
        price: form.expected_price || undefined,
        state: form.state || undefined,
      })
        .then((res) => setMarketInfo(res.data))
        .catch(() => setMarketInfo(null));
    }, 400);

    return () => clearTimeout(timer);
  }, [form?.crop_name, form?.expected_price, form?.state]);

  function handleNewImages(e) {
    const files = Array.from(e.target.files).slice(0, 6);
    setNewImages((prev) => [...prev, ...files].slice(0, 6));
    const newP = files.map((f) => URL.createObjectURL(f));
    setPreviews((prev) => [...prev, ...newP].slice(0, 6));
  }

  async function handleDeleteExistingImage(imageId) {
    if (!window.confirm('Delete this photo?')) return;
    try {
      await deleteCropImage(id, imageId);
      setExistingImages((imgs) => imgs.filter((img) => img.id !== imageId));
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  function removeNewImage(index) {
    setNewImages((imgs) => imgs.filter((_, i) => i !== index));
    setPreviews((prevs) => prevs.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => { if (v !== '') fd.append(k, v); });
      newImages.forEach((img) => fd.append('images', img));
      await updateListing(id, fd);
      navigate('/farmer/listings');
    } catch (err) {
      setError(apiErrorMessage(err));
      setSubmitting(false);
    }
  }

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;
  if (!form) return <p className="text-gray-500">Listing not found.</p>;

  return (
    <div className="max-w-3xl pb-12">
      <h1 className="text-2xl font-black text-gray-900 mb-1">Edit Produce Listing</h1>
      <p className="text-gray-500 text-sm mb-6">Update produce quantity, pricing, certifications, or photos.</p>
      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic specifications */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>🌱</span> Crop &amp; Cultivation
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Crop Name <span className="text-red-500">*</span></label>
              <input required className="input" value={form.crop_name} onChange={(e) => set('crop_name', e.target.value)} />
            </div>
            <div>
              <label className="label">Category</label>
              <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Farming Method</label>
              <select className="input" value={form.farming_method} onChange={(e) => set('farming_method', e.target.value)}>
                {FARMING_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Certifications</label>
              <input className="input" value={form.certifications} onChange={(e) => set('certifications', e.target.value)} placeholder="e.g. India Organic, Jaivik Bharat" />
            </div>
          </div>
        </div>

        {/* Pricing & Market Intelligence */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>⚖️</span> Pricing &amp; Market Intelligence
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Available Quantity</label>
              <input required type="number" min="0.1" step="0.1" className="input" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} />
            </div>
            <div>
              <label className="label">Unit</label>
              <select className="input" value={form.unit} onChange={(e) => set('unit', e.target.value)}>
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Quality Grade</label>
              <select className="input" value={form.quality_grade} onChange={(e) => set('quality_grade', e.target.value)}>
                {QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Expected Price (₹)</label>
              <input required type="number" min="0" className="input" value={form.expected_price} onChange={(e) => set('expected_price', e.target.value)} />
            </div>
            <div>
              <label className="label">Price Unit</label>
              <input className="input" value={form.price_unit} onChange={(e) => set('price_unit', e.target.value)} />
            </div>
          </div>

          {/* Reference Market Intelligence */}
          {marketInfo?.priceInfo && (
            <div className="p-4 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  📊 Reference Mandi Price Indicator
                </span>
                <span className="text-[10px] text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                  {marketInfo.priceInfo.dataSource}
                </span>
              </div>
              <p className="text-sm font-semibold text-gray-900">
                Typical Mandi Range: ₹{marketInfo.priceInfo.minPrice} - ₹{marketInfo.priceInfo.maxPrice} {marketInfo.priceInfo.unit}
              </p>
              {marketInfo.analysis && (
                <span className="inline-block text-xs font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">
                  {marketInfo.analysis.message}
                </span>
              )}
              <p className="text-[11px] text-gray-500 italic mt-1">
                ⚠️ {marketInfo.priceInfo.disclaimer}
              </p>
            </div>
          )}
        </div>

        {/* Location & Details */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>📍</span> Location &amp; Harvest Date
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Location / Village</label>
              <input required className="input" value={form.location} onChange={(e) => set('location', e.target.value)} />
            </div>
            <div>
              <label className="label">District</label>
              <input className="input" value={form.district} onChange={(e) => set('district', e.target.value)} />
            </div>
            <div>
              <label className="label">State</label>
              <select className="input" value={form.state} onChange={(e) => set('state', e.target.value)}>
                {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Description</label>
            <textarea rows={3} className="input" value={form.description} onChange={(e) => set('description', e.target.value)} />
          </div>
        </div>

        {/* Existing & New Images */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>📷</span> Produce Photos
          </h2>

          {existingImages.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-700 mb-2">Current Photos:</p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                {existingImages.map((img) => (
                  <div key={img.id} className="relative group rounded-xl overflow-hidden border border-gray-200 aspect-square">
                    <img src={img.image_url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleDeleteExistingImage(img.id)}
                      className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 shadow hover:bg-red-700"
                      title="Delete photo"
                    >
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-gray-700 mb-1">Add More Photos:</p>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={handleNewImages}
              className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-brand-100 file:text-brand-700 hover:file:bg-brand-200"
            />
            {previews.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mt-3">
                {previews.map((p, i) => (
                  <div key={i} className="relative rounded-xl overflow-hidden border border-gray-200 aspect-square">
                    <img src={p} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeNewImage(i)}
                      className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1"
                    >
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex gap-4">
          <button type="submit" disabled={submitting} className="btn-primary flex-1 py-3 text-base font-bold shadow-md">
            {submitting ? 'Saving Changes...' : 'Save Produce Changes'}
          </button>
          <button type="button" onClick={() => navigate(-1)} className="btn-ghost">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
