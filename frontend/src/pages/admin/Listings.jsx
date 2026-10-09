import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAdminListings, moderateListingAdmin, removeListingAdmin, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import ErrorBanner from '../../components/ErrorBanner';
import SuccessBanner from '../../components/SuccessBanner';

export default function AdminListings() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadListings = () => {
    setLoading(true);
    getAdminListings()
      .then((res) => setListings(res.data.listings || []))
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadListings(); }, []);

  async function handleModerate(id, status) {
    try {
      await moderateListingAdmin(id, status);
      setSuccess(`Listing marked ${status}`);
      loadListings();
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  async function handleRemove(id) {
    if (!window.confirm('Remove this listing?')) return;
    try {
      await removeListingAdmin(id);
      setSuccess('Listing removed.');
      loadListings();
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Listings Moderation</h1>
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {loading ? <Spinner /> : (
        <div className="space-y-3">
          {listings.map((l) => (
            <div key={l.id} className="card p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-gray-900">{l.crop_name}</p>
                <p className="text-xs text-gray-500">₹{l.expected_price} · {l.location} · Farmer: {l.farmer_name}</p>
              </div>
              <div className="flex gap-2 items-center">
                <StatusBadge status={l.status} size="sm" />
                <button onClick={() => handleModerate(l.id, 'APPROVED')} className="btn-primary btn-sm text-xs py-1 px-2">Approve</button>
                <button onClick={() => handleRemove(l.id)} className="btn-ghost btn-sm text-xs py-1 px-2 text-red-600">Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
