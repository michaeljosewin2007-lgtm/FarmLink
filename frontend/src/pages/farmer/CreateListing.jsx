import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { createListing, getMarketIntelligence, apiErrorMessage } from '../../services/api';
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

export default function FarmerCreateListing() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    crop_name: '', category: 'Grains', quantity: '', unit: 'quintal',
    quality_grade: 'Grade A (Premium)', expected_price: '', price_unit: 'per quintal',
    farming_method: 'Conventional Farming', certifications: '',
    location: '', district: '', state: 'Tamil Nadu',
    harvest_date: '', available_from_date: '', description: '',
  });

  const [images, setImages] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Market intelligence state
  const [marketInfo, setMarketInfo] = useState(null);
  const [marketLoading, setMarketLoading] = useState(false);

  function set(key, val) { setForm((f) => ({ ...f, [key]: val })); }

  // Live market price intelligence query
  useEffect(() => {
    if (!form.crop_name || form.crop_name.trim().length < 2) {
      setMarketInfo(null);
      return;
    }
    const timer = setTimeout(() => {
      setMarketLoading(true);
      getMarketIntelligence({
        crop: form.crop_name.trim(),
        price: form.expected_price || undefined,
        state: form.state || undefined
      })
        .then((res) => setMarketInfo(res.data))
        .catch(() => setMarketInfo(null))
        .finally(() => setMarketLoading(false));
    }, 400);

    return () => clearTimeout(timer);
  }, [form.crop_name, form.expected_price, form.state]);

  function handleImages(e) {
    const selected = Array.from(e.target.files).slice(0, 6);
    setImages((prev) => [...prev, ...selected].slice(0, 6));
    const newPreviews = selected.map((f) => URL.createObjectURL(f));
    setPreviews((prev) => [...prev, ...newPreviews].slice(0, 6));
  }

  function removeImage(index) {
    setImages((imgs) => imgs.filter((_, i) => i !== index));
    setPreviews((prevs) => prevs.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => { if (v !== '') fd.append(k, v); });
      images.forEach((img) => fd.append('images', img));
      await createListing(fd);
      navigate('/farmer/listings');
    } catch (err) {
      setError(apiErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-gray-900">List Your Agricultural Produce</h1>
        <p className="text-gray-600 text-sm mt-1">
          Publish crop specifications and connect directly with bulk verified buyers across India.
        </p>
      </div>

      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Crop Basics */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>🌱</span> Crop &amp; Category
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Crop Name <span className="text-red-500">*</span></label>
              <input
                required
                className="input"
                value={form.crop_name}
                onChange={(e) => set('crop_name', e.target.value)}
                placeholder="e.g. Paddy (Swarna), Tomato, Onion"
              />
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
              <label className="label">Certifications (if any)</label>
              <input
                className="input"
                value={form.certifications}
                onChange={(e) => set('certifications', e.target.value)}
                placeholder="e.g. Jaivik Bharat, India Organic, None"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Quantity & Pricing with Live Market Reference Box */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>⚖️</span> Quantity, Quality &amp; Price Intelligence
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Available Quantity <span className="text-red-500">*</span></label>
              <input
                required
                type="number"
                min="0.1"
                step="0.1"
                className="input"
                value={form.quantity}
                onChange={(e) => set('quantity', e.target.value)}
                placeholder="e.g. 50"
              />
            </div>
            <div>
              <label className="label">Quantity Unit</label>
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
              <label className="label">Expected Price (₹) <span className="text-red-500">*</span></label>
              <input
                required
                type="number"
                min="0"
                className="input"
                value={form.expected_price}
                onChange={(e) => set('expected_price', e.target.value)}
                placeholder="e.g. 2400"
              />
            </div>
            <div>
              <label className="label">Price Unit</label>
              <input
                className="input"
                value={form.price_unit}
                onChange={(e) => set('price_unit', e.target.value)}
                placeholder="per quintal"
              />
            </div>
          </div>

          {/* Live Market Price Intelligence Indicator */}
          {marketInfo?.priceInfo && (
            <div className="mt-3 p-4 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1">
                  📊 Reference Mandi Price Intelligence
                </span>
                <span className="text-[10px] text-gray-500 bg-white px-2 py-0.5 rounded border border-gray-200">
                  {marketInfo.priceInfo.dataSource}
                </span>
              </div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-sm font-semibold text-gray-800">Typical APMC Range:</span>
                <span className="text-base font-extrabold text-brand-800">
                  ₹{marketInfo.priceInfo.minPrice} - ₹{marketInfo.priceInfo.maxPrice} {marketInfo.priceInfo.unit}
                </span>
                <span className="text-xs text-gray-500">
                  ({marketInfo.priceInfo.market}, {marketInfo.priceInfo.state})
                </span>
              </div>

              {marketInfo.analysis && (
                <div className="pt-1">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold ${
                    marketInfo.analysis.position === 'WITHIN_RANGE'
                      ? 'bg-emerald-100 text-emerald-800'
                      : marketInfo.analysis.position === 'BELOW_RANGE'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}>
                    {marketInfo.analysis.message}
                  </span>
                </div>
              )}

              <p className="text-[11px] text-gray-500 italic mt-1">
                ⚠️ {marketInfo.priceInfo.disclaimer}
              </p>
            </div>
          )}
        </div>

        {/* Section 3: Location & Dates */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>📍</span> Location &amp; Harvest Timeline
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Village / Town <span className="text-red-500">*</span></label>
              <input
                required
                className="input"
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
                placeholder="e.g. Alangudi"
              />
            </div>
            <div>
              <label className="label">District <span className="text-red-500">*</span></label>
              <input
                required
                className="input"
                value={form.district}
                onChange={(e) => set('district', e.target.value)}
                placeholder="e.g. Pudukkottai"
              />
            </div>
            <div>
              <label className="label">State</label>
              <select className="input" value={form.state} onChange={(e) => set('state', e.target.value)}>
                {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Harvest Date (Approx)</label>
              <input
                type="date"
                className="input"
                value={form.harvest_date}
                onChange={(e) => set('harvest_date', e.target.value)}
              />
            </div>
            <div>
              <label className="label">Available For Pickup From</label>
              <input
                type="date"
                className="input"
                value={form.available_from_date}
                onChange={(e) => set('available_from_date', e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Produce Description &amp; Packaging Details</label>
            <textarea
              rows={3}
              className="input"
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              placeholder="Describe variety (e.g. CR 1009 Sub 1), moisture content, bag packing type, loading assistance..."
            />
          </div>
        </div>

        {/* Section 4: Produce Images */}
        <div className="card p-6 space-y-4">
          <h2 className="font-bold text-gray-900 border-b border-gray-100 pb-2 flex items-center gap-2">
            <span>📷</span> Produce Photos (Up to 6)
          </h2>
          <p className="text-xs text-gray-500">
            Clear daylight photos of produce, harvested heaps, or field increase buyer inquiries significantly.
          </p>

          <input
            type="file"
            accept="image/*"
            multiple
            onChange={handleImages}
            className="block w-full text-sm text-gray-600 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:bg-brand-100 file:text-brand-700 hover:file:bg-brand-200 cursor-pointer"
          />

          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 mt-3">
              {previews.map((p, i) => (
                <div key={i} className="relative group rounded-xl overflow-hidden border border-gray-200 aspect-square">
                  <img src={p} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 opacity-90 hover:opacity-100 shadow-sm"
                    title="Remove image"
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

        <div className="flex gap-4">
          <button type="submit" disabled={submitting} className="btn-primary flex-1 py-3 text-base font-bold shadow-md">
            {submitting ? 'Publishing Produce...' : 'Publish Produce Listing'}
          </button>
          <button type="button" onClick={() => navigate(-1)} className="btn-ghost">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
