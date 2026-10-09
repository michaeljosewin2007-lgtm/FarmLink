import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMyListings, setListingStatus, deleteListing, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';
import ErrorBanner from '../../components/ErrorBanner';

export default function FarmerMyListings() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyListings().then((r) => setListings(r.data.listings || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function changeStatus(id, status) {
    setError('');
    try {
      const r = await setListingStatus(id, status);
      setListings((prev) => prev.map((l) => l.id === id ? r.data.listing : l));
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to delete this listing?')) return;
    setError('');
    try {
      await deleteListing(id);
      setListings((prev) => prev.filter((l) => l.id !== id));
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">My Crop Listings</h1>
        <Link to="/farmer/listings/new" className="btn-primary">+ Add Crop</Link>
      </div>
      <ErrorBanner message={error} />

      {listings.length === 0 ? (
        <EmptyState title="No listings yet" description="Publish your first produce listing to reach potential buyers." action={<Link to="/farmer/listings/new" className="btn-primary">List a Crop</Link>} />
      ) : (
        <div className="space-y-3">
          {listings.map((l) => (
            <div key={l.id} className="card p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 rounded-xl bg-brand-50 flex-shrink-0 overflow-hidden">
                {l.images?.[0] ? (
                  <img src={l.images[0].image_url} alt={l.crop_name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-brand-200">🌾</div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-gray-900">{l.crop_name}</h3>
                  <StatusBadge status={l.status} />
                </div>
                <p className="text-sm text-gray-500 mt-0.5">
                  ₹{Number(l.expected_price).toLocaleString('en-IN')} {l.price_unit} · {l.quantity} {l.unit} · {l.location}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 flex-shrink-0">
                <Link to={`/marketplace/${l.id}`} className="btn-ghost btn-sm text-sm">View</Link>
                <Link to={`/farmer/listings/${l.id}/edit`} className="btn-secondary btn-sm text-sm">Edit</Link>
                {l.status === 'ACTIVE' && <button onClick={() => changeStatus(l.id, 'PAUSED')} className="btn-ghost btn-sm text-sm">Pause</button>}
                {l.status === 'PAUSED' && <button onClick={() => changeStatus(l.id, 'ACTIVE')} className="btn-ghost btn-sm text-sm">Resume</button>}
                {l.status !== 'SOLD' && <button onClick={() => changeStatus(l.id, 'SOLD')} className="btn-ghost btn-sm text-sm text-green-700">Mark Sold</button>}
                <button onClick={() => handleDelete(l.id)} className="btn-ghost btn-sm text-sm text-red-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
