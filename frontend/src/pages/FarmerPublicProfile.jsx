import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPublicFarmer } from '../services/api';
import CropCard from '../components/CropCard';
import VerificationBadge from '../components/VerificationBadge';
import StarRating from '../components/StarRating';
import Spinner from '../components/Spinner';

export default function FarmerPublicProfile() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPublicFarmer(id)
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="container-page py-16 flex justify-center"><Spinner /></div>;
  if (!data) return <div className="container-page py-16"><p className="text-gray-500">Farmer not found.</p></div>;

  const { profile, listings, rating, reviews, recentTrades, completedTradesCount } = data;

  return (
    <div className="container-page py-8">
      {/* ✅ Profile Header Card */}
      <div className="card p-6 md:p-8 mb-8">
        <div className="flex flex-col sm:flex-row gap-6 items-start">
          <div className="flex-shrink-0">
            {profile.profile_photo_url ? (
              <img src={profile.profile_photo_url} alt={profile.full_name} className="w-24 h-24 rounded-2xl object-cover border-2 border-brand-100" />
            ) : (
              <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-brand-600 to-emerald-700 text-white flex items-center justify-center text-3xl font-black">
                {profile.full_name?.[0]?.toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-black text-gray-900">{profile.full_name}</h1>
              <VerificationBadge status={profile.verification_status} />
              {completedTradesCount > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-black bg-emerald-100 text-emerald-800">
                  ✓ {completedTradesCount} Verified Trade{completedTradesCount > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {profile.farm_name && (
              <p className="text-brand-700 font-bold text-sm">{profile.farm_name}</p>
            )}

            <div className="flex flex-wrap gap-4 mt-2 text-sm text-gray-600">
              {profile.location && <span>📍 {profile.location}</span>}
              {profile.district && <span className="text-gray-500">— {profile.district}</span>}
              {profile.state && <span>🗺 {profile.state}</span>}
              {profile.experience_years && <span>🌱 {profile.experience_years} yrs experience</span>}
              {profile.crops_grown && <span>🌾 Grows: {profile.crops_grown}</span>}
            </div>

            <div className="flex items-center gap-2 mt-2">
              <StarRating rating={rating?.average} />
              <span className="text-sm text-gray-600 font-medium">
                {rating?.average ? `${rating.average}/5` : 'No reviews yet'} &nbsp;({rating?.count} ratings)
              </span>
            </div>

            {profile.bio && (
              <p className="text-gray-600 text-sm mt-3 leading-relaxed max-w-2xl border-t border-gray-100 pt-3">
                {profile.bio}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        {/* Left column: listings + trades */}
        <div className="md:col-span-2 space-y-8">
          {/* Active listings */}
          <div>
            <h2 className="text-xl font-black text-gray-900 mb-4">
              Available Produce ({listings.length})
            </h2>
            {listings.length === 0 ? (
              <div className="card p-8 text-center text-gray-500 border-dashed border-2 border-gray-200">
                No active produce listings right now.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-5">
                {listings.map((l) => (
                  <CropCard
                    key={l.id}
                    listing={{ ...l, farmer_name: profile.full_name, farmer_verification: profile.verification_status }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* ✅ Verified Completed Trade History Table */}
          {recentTrades && recentTrades.length > 0 && (
            <div className="card p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-black text-gray-900 text-base">Verified Completed Trades</h3>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                  {recentTrades.length} Completed
                </span>
              </div>
              <p className="text-xs text-gray-500 italic mb-3">
                These are real agricultural trade transactions completed on FarmLink. Data sourced directly from confirmed transactions.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-600 uppercase border-y border-gray-100">
                    <tr>
                      <th className="py-2.5 px-3">Crop</th>
                      <th className="py-2.5 px-3">Volume</th>
                      <th className="py-2.5 px-3">Settled Price</th>
                      <th className="py-2.5 px-3">Region</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {recentTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="py-2.5 px-3 font-bold text-gray-900">{t.crop_name}</td>
                        <td className="py-2.5 px-3 text-gray-700">{t.quantity} {t.unit}</td>
                        <td className="py-2.5 px-3 font-bold text-emerald-700">
                          ₹{Number(t.agreed_price).toLocaleString('en-IN')} {t.price_unit}
                        </td>
                        <td className="py-2.5 px-3 text-gray-500">{t.pickup_location}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right column: reviews */}
        <div>
          <h3 className="text-base font-black text-gray-900 mb-4">
            Buyer Reviews ({rating?.count || 0})
          </h3>
          {reviews && reviews.length > 0 ? (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div key={r.id} className="card p-4">
                  <div className="flex items-center gap-1 mb-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <span key={s} className={s <= r.rating ? 'text-amber-400 text-sm' : 'text-gray-200 text-sm'}>★</span>
                    ))}
                    <span className="text-xs text-gray-500 ml-1">{r.rating}/5</span>
                  </div>
                  {r.review_text && (
                    <p className="text-sm text-gray-700 leading-relaxed">{r.review_text}</p>
                  )}
                  <p className="text-[10px] text-gray-400 mt-2">
                    {new Date(r.created_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="card p-6 text-center text-gray-400 text-sm border-dashed border-2 border-gray-200">
              No reviews yet
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
