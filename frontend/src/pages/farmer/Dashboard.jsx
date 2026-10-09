import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFarmerDashboard } from '../../services/api';
import { useAuth } from '../../hooks/useAuth.jsx';
import Spinner from '../../components/Spinner';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import VerificationBadge from '../../components/VerificationBadge';

function timeAgo(d) {
  if (!d) return '';
  const diff = Date.now() - new Date(d.replace(' ', 'T') + 'Z').getTime();
  const days = Math.floor(diff / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return '1d ago';
  if (days < 30) return `${days}d ago`;
  return new Date(d).toLocaleDateString('en-IN');
}

export default function FarmerDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getFarmerDashboard()
      .then((r) => setData(r.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  const profile = user?.profile;
  const stats = data?.stats;
  const matchedDemand = data?.matchedDemand || [];
  const recentTrades = data?.recentTrades || [];

  return (
    <div className="space-y-6">
      {/* Welcome Hero Banner */}
      <div className="bg-gradient-to-r from-brand-800 to-emerald-900 text-white rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <h1 className="text-2xl font-black">Namaste, {profile?.full_name?.split(' ')[0] || 'Farmer'} 👋</h1>
            <VerificationBadge status={profile?.verification_status} />
          </div>
          <p className="text-emerald-100 text-sm max-w-xl">
            {profile?.farm_name ? `${profile.farm_name} • ` : ''}{profile?.location || 'Direct Farm Marketplace'}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Link to="/market-prices" className="btn-secondary bg-white/10 text-white border-white/20 hover:bg-white/20 text-sm">
            📊 Mandi Prices
          </Link>
          <Link to="/farmer/listings/new" className="btn-primary bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm shadow-md">
            + Add Produce
          </Link>
        </div>
      </div>

      {/* Primary KPI Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard label="Active Produce" value={stats.activeListings} icon="🌾" />
          <StatCard label="Active Offers" value={stats.activeOffers || 0} icon="🤝" color="amber" />
          <StatCard label="Completed Trades" value={stats.completedTradesCount || 0} icon="✅" color="emerald" />
          <StatCard label="New Inquiries" value={stats.pendingInquiries} icon="📩" color="amber" />
          <StatCard label="Total Inquiries" value={stats.totalInquiries} icon="💬" />
          <StatCard label="Profile Setup" value={`${stats.profileCompletion}%`} icon="👤" />
        </div>
      )}

      {/* Matched Buyer Demand / Smart Matching Engine */}
      <div className="card p-5 border-2 border-emerald-100 bg-emerald-50/40">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-emerald-600 text-white rounded-lg text-sm">🎯</span>
            <div>
              <h2 className="font-extrabold text-gray-900 text-base">Matched Buyer Demand</h2>
              <p className="text-xs text-gray-600">Smart AI matching your active harvest with direct buyer requirements</p>
            </div>
          </div>
          <Link to="/requirements" className="text-xs font-semibold text-brand-700 hover:underline">
            Browse All Requirements &rarr;
          </Link>
        </div>

        {matchedDemand.length === 0 ? (
          <div className="text-center py-5 bg-white rounded-xl border border-emerald-100 p-4">
            <p className="text-sm text-gray-600 mb-2">No direct crop matches right now. Keep your listings up to date to get matched automatically!</p>
            <Link to="/requirements" className="btn-secondary btn-sm">Explore Open Requirements</Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {matchedDemand.map((m, idx) => (
              <div key={idx} className="bg-white rounded-xl p-4 border border-emerald-200 shadow-sm flex flex-col justify-between hover:border-emerald-400 transition-all">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="font-bold text-gray-900 text-sm">{m.requirement.crop_name}</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                      {m.score}% Match
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mb-1">
                    Buyer: <span className="font-semibold text-gray-800">{m.requirement.buyer_name || m.requirement.business_name || 'Verified Buyer'}</span>
                  </p>
                  <p className="text-xs text-gray-500 mb-2">
                    Req: {m.requirement.quantity} {m.requirement.unit} • Max ₹{m.requirement.max_price || 'Negotiable'}
                  </p>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {m.reasons?.map((r, rIdx) => (
                      <span key={rIdx} className="text-[10px] bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded">
                        ✓ {r}
                      </span>
                    ))}
                  </div>
                </div>
                <Link to={`/requirements/${m.requirement.id}`} className="btn-primary btn-sm w-full text-center text-xs py-1.5">
                  Supply Produce &rarr;
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Two Column Layout: Crops & Inquiries */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Active Produce */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900">My Active Produce</h2>
            <Link to="/farmer/listings" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>
          </div>
          {!data?.recentListings?.length ? (
            <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm mb-3">You haven't listed any crops yet.</p>
              <Link to="/farmer/listings/new" className="btn-primary btn-sm">List your first crop</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {data.recentListings.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-xl hover:bg-gray-100/80 transition-colors">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-gray-900 text-sm">{l.crop_name}</p>
                      {l.farming_method && (
                        <span className="text-[10px] bg-brand-100 text-brand-800 font-semibold px-1.5 py-0.5 rounded">
                          {l.farming_method}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-600 mt-0.5">
                      ₹{Number(l.expected_price).toLocaleString('en-IN')} {l.price_unit} • {l.quantity} {l.unit}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={l.status} />
                    <Link to={`/farmer/listings/${l.id}/edit`} className="text-xs font-semibold text-brand-700 bg-white border border-gray-200 px-2 py-1 rounded-md hover:bg-gray-50">
                      Edit
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Inquiries & Offers */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900">Recent Deals &amp; Messages</h2>
            <Link to="/farmer/inquiries" className="text-sm font-medium text-brand-600 hover:underline">View all</Link>
          </div>
          {!data?.recentInquiries?.length ? (
            <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm">No buyer inquiries yet. Active produce with clear photos attract high-paying buyers.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.recentInquiries.map((i) => (
                <Link
                  key={i.id}
                  to={`/inquiries/${i.id}`}
                  className="flex items-center justify-between gap-3 p-3 bg-gray-50 hover:bg-brand-50/50 rounded-xl transition-colors border border-transparent hover:border-brand-200"
                >
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{i.buyer_name || 'Buyer Inquiry'}</p>
                    <p className="text-xs text-gray-500">{i.crop_name || 'Crop Trade'} · {timeAgo(i.created_at)}</p>
                  </div>
                  <StatusBadge status={i.status} size="sm" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Completed Trades History */}
      {recentTrades.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-bold text-gray-900 text-base">Completed Trade History</h2>
              <p className="text-xs text-gray-500">Verified agricultural trade transactions completed on FarmLink</p>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
              {recentTrades.length} Trade{recentTrades.length > 1 ? 's' : ''} Completed
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-600 uppercase border-y border-gray-100">
                <tr>
                  <th className="py-2.5 px-3">Crop</th>
                  <th className="py-2.5 px-3">Volume</th>
                  <th className="py-2.5 px-3">Settled Price</th>
                  <th className="py-2.5 px-3">Pickup / Delivery</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentTrades.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50">
                    <td className="py-2.5 px-3 font-semibold text-gray-900">{t.crop_name}</td>
                    <td className="py-2.5 px-3 text-gray-700">{t.quantity} {t.unit}</td>
                    <td className="py-2.5 px-3 font-bold text-emerald-700">₹{Number(t.agreed_price).toLocaleString('en-IN')} {t.price_unit}</td>
                    <td className="py-2.5 px-3 text-gray-500">{t.pickup_location} &rarr; {t.delivery_location}</td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        ✓ {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
