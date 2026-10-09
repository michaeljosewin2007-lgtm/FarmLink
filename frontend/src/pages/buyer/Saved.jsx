import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getSavedListings, unsaveListing, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import EmptyState from '../../components/EmptyState';
import CropCard from '../../components/CropCard';
import ErrorBanner from '../../components/ErrorBanner';

export default function BuyerSaved() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getSavedListings()
      .then((res) => setListings(res.data.savedListings || []))
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  async function handleRemove(e, id) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await unsaveListing(id);
      setListings((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Saved Crops</h1>
        <p className="text-sm text-gray-500 mt-1">Produce you've bookmarked for inquiries.</p>
      </div>

      <ErrorBanner message={error} />

      {listings.length === 0 ? (
        <EmptyState
          title="No saved crops yet"
          description="Click the save button on any produce listing to bookmark it."
          action={<Link to="/marketplace" className="btn-primary">Explore Marketplace</Link>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((listing) => (
            <div key={listing.id} className="relative group">
              <CropCard listing={listing} />
              <button
                onClick={(e) => handleRemove(e, listing.id)}
                className="absolute top-2 right-2 z-10 p-1.5 rounded-full bg-white/90 text-red-500 hover:bg-white shadow transition-all"
                title="Remove from saved"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
