import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBuyerInquiries } from '../../services/api';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';

export default function BuyerInquiries() {
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getBuyerInquiries().then((r) => setInquiries(r.data.inquiries || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-4">My Inquiries</h1>

      {inquiries.length === 0 ? (
        <EmptyState title="No inquiries sent" description="Find produce on the marketplace and contact farmers directly." action={<Link to="/marketplace" className="btn-primary">Browse Produce</Link>} />
      ) : (
        <div className="space-y-3">
          {inquiries.map((inq) => (
            <Link key={inq.id} to={`/inquiries/${inq.id}`} className="card p-4 flex items-start gap-4 hover:shadow-md transition-shadow block">
              <div className="w-10 h-10 rounded-full bg-brand-600 flex items-center justify-center text-white font-bold flex-shrink-0">
                {inq.farmer_name?.[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900">{inq.farmer_name}</p>
                <p className="text-sm text-gray-600 mt-0.5">{inq.listing_crop_name ? `About: ${inq.listing_crop_name}` : 'Produce inquiry'}</p>
                {inq.message && <p className="text-sm text-gray-500 mt-1 truncate">{inq.message}</p>}
              </div>
              <StatusBadge status={inq.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
