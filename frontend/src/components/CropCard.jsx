import { Link } from 'react-router-dom';
import VerificationBadge from './VerificationBadge';

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr.replace(' ', 'T') + 'Z').getTime();
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  if (days <= 0) return 'Today';
  if (days === 1) return '1 day ago';
  if (days < 30) return `${days} days ago`;
  return new Date(dateStr).toLocaleDateString();
}

export default function CropCard({ listing }) {
  return (
    <Link to={`/marketplace/${listing.id}`} className="card overflow-hidden hover:shadow-lg transition-shadow group flex flex-col">
      <div className="aspect-[4/3] bg-brand-50 overflow-hidden relative">
        {listing.cover_image ? (
          <img src={listing.cover_image} alt={listing.crop_name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-brand-300">
            <svg className="w-14 h-14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" /><path d="M11 20v-5" /></svg>
          </div>
        )}
        <span className="absolute top-2 left-2 badge bg-white/95 text-gray-700 shadow">{listing.quality_grade}</span>
      </div>
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-gray-900 text-base leading-tight">{listing.crop_name}</h3>
          <VerificationBadge status={listing.farmer_verification} size="sm" />
        </div>
        <p className="text-brand-700 font-bold text-lg">₹{listing.expected_price.toLocaleString('en-IN')} <span className="text-sm font-normal text-gray-500">{listing.price_unit}</span></p>
        <div className="text-sm text-gray-500 flex flex-wrap gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9.69 18.933l.003.001C9.89 19.02 10 19 10 19s.11.02.308-.066l.002-.001.006-.003.018-.008a5.741 5.741 0 00.281-.14c.186-.096.446-.24.757-.433.62-.384 1.445-.966 2.274-1.765C15.302 14.988 17 12.493 17 9A7 7 0 103 9c0 3.492 1.698 5.988 3.355 7.584a13.731 13.731 0 002.273 1.765 11.842 11.842 0 00.976.544l.062.029.018.008.006.003zM10 11.25a2.25 2.25 0 100-4.5 2.25 2.25 0 000 4.5z" clipRule="evenodd" /></svg>
            {listing.location}
          </span>
          <span>{listing.quantity} {listing.unit}</span>
        </div>
        <div className="mt-auto pt-2 flex items-center justify-between text-xs text-gray-400 border-t border-gray-100">
          <span>By {listing.farmer_name}</span>
          <span>{timeAgo(listing.created_at)}</span>
        </div>
      </div>
    </Link>
  );
}
