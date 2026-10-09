import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getMyRequirements, deleteRequirement, updateRequirement, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import EmptyState from '../../components/EmptyState';
import ErrorBanner from '../../components/ErrorBanner';

export default function BuyerRequirements() {
  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyRequirements().then((r) => setRequirements(r.data.requirements || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function handleClose(id) {
    setError('');
    try {
      await updateRequirement(id, { status: 'CLOSED' });
      setRequirements((prev) => prev.map((r) => r.id === id ? { ...r, status: 'CLOSED' } : r));
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this requirement?')) return;
    setError('');
    try {
      await deleteRequirement(id);
      setRequirements((prev) => prev.filter((r) => r.id !== id));
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">My Demand Postings</h1>
        <Link to="/requirements/new" className="btn-primary">+ Post Requirement</Link>
      </div>
      <ErrorBanner message={error} />

      {requirements.length === 0 ? (
        <EmptyState title="No active requirements" description="Post what you need and let growers supply your business." action={<Link to="/requirements/new" className="btn-primary">Post Requirement</Link>} />
      ) : (
        <div className="space-y-3">
          {requirements.map((r) => (
            <div key={r.id} className="card p-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-gray-900">{r.crop_name}</h3>
                <p className="text-sm text-gray-500">{r.quantity} {r.unit} · {r.quality_grade || 'Standard'}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleClose(r.id)} className="btn-ghost btn-sm text-xs">Close</button>
                <button onClick={() => handleDelete(r.id)} className="btn-ghost btn-sm text-xs text-red-600">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
