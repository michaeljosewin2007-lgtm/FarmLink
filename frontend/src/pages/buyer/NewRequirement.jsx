import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createRequirement, apiErrorMessage } from '../../services/api';
import ErrorBanner from '../../components/ErrorBanner';

const CATEGORIES = ['Grains', 'Vegetables', 'Fruits', 'Oilseeds', 'Other'];
const UNITS = ['kg', 'quintal', 'tonne', 'bag', 'box', 'dozen', 'piece'];

export default function NewRequirement() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    crop_name: '', category: 'Vegetables', quantity: '', unit: 'quintal',
    quality_grade: 'Grade A', preferred_location: '', max_price: '', price_unit: 'per quintal',
    required_by_date: '', description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function set(key, val) { setForm((f) => ({ ...f, [key]: val })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await createRequirement(form);
      navigate('/buyer/requirements');
    } catch (err) {
      setError(apiErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Post a Crop Requirement</h1>
      <p className="text-gray-500 text-sm mb-6">Tell farmers what produce you need for your business.</p>
      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="card p-6 space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Crop name</label>
            <input required className="input" value={form.crop_name} onChange={(e) => set('crop_name', e.target.value)} placeholder="e.g. Tomato" />
          </div>
          <div>
            <label className="label">Category</label>
            <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Quantity needed</label>
            <input required type="number" min="0.1" step="0.1" className="input" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} />
          </div>
          <div>
            <label className="label">Unit</label>
            <select className="input" value={form.unit} onChange={(e) => set('unit', e.target.value)}>
              {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="label">Preferred Location</label>
          <input className="input" value={form.preferred_location} onChange={(e) => set('preferred_location', e.target.value)} placeholder="e.g. Chennai or within 50 km" />
        </div>

        <div>
          <label className="label">Description</label>
          <textarea rows={3} className="input" value={form.description} onChange={(e) => set('description', e.target.value)} />
        </div>

        <button type="submit" disabled={submitting} className="btn-primary w-full">{submitting ? 'Posting...' : 'Post Requirement'}</button>
      </form>
    </div>
  );
}
