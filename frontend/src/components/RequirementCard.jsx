import { Link } from 'react-router-dom';
import VerificationBadge from './VerificationBadge';

export default function RequirementCard({ req }) {
  return (
    <Link to={`/requirements/${req.id}`} className="card p-5 hover:shadow-md transition-shadow flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-2 mb-2">
          <h3 className="font-bold text-gray-900 text-lg leading-tight">{req.crop_name}</h3>
          <span className="badge bg-brand-100 text-brand-700 text-xs">{req.category}</span>
        </div>
        <p className="text-sm text-gray-600 font-medium">Quantity: {req.quantity} {req.unit}</p>
        {req.max_price && (
          <p className="text-sm text-brand-700 font-semibold mt-1">
            Max Budget: ₹{Number(req.max_price).toLocaleString('en-IN')} {req.price_unit}
          </p>
        )}
        {req.preferred_location && (
          <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
            📍 {req.preferred_location}
          </p>
        )}
        {req.description && (
          <p className="text-xs text-gray-500 mt-2 line-clamp-2">{req.description}</p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-400">
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-gray-700">{req.buyer_name}</span>
          <VerificationBadge status={req.buyer_verification} size="sm" />
        </div>
        {req.required_by_date && (
          <span>By {new Date(req.required_by_date).toLocaleDateString('en-IN')}</span>
        )}
      </div>
    </Link>
  );
}
