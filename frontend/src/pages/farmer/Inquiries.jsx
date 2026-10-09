import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFarmerInquiries } from '../../services/api';
import Spinner from '../../components/Spinner';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';

export default function FarmerInquiries() {
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getFarmerInquiries().then((r) => setInquiries(r.data.inquiries || [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Buyer Inquiries</h1>

      {inquiries.length === 0 ? (
        <EmptyState title="No inquiries yet" description="When buyers contact you regarding your crops, messages will appear here." />
      ) : (
        <div className="space-y-3">
          {inquiries.map((inq) => (
            <Link key={inq.id} to={`/inquiries/${inq.id}`} className="card p-4 flex items-start gap-4 hover:shadow-md transition-shadow block">
              <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold flex-shrink-0">
                {inq.buyer_name?.[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900">{inq.buyer_name}</p>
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
