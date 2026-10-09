import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getBuyerDashboard, getBuyerMatches } from '../../services/api';
import { useAuth } from '../../hooks/useAuth.jsx';
import Spinner from '../../components/Spinner';
import StatCard from '../../components/StatCard';
import StatusBadge from '../../components/StatusBadge';
import CropCard from '../../components/CropCard';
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

export default function BuyerDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getBuyerDashboard().then((r) => setData(r.data)).catch(() => {}),
      getBuyerMatches().then((r) => setMatches(r.data.matches || [])).catch(() => {})
    ]).finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  const profile = user?.profile;
  const stats = data?.stats;
  const recentTrades = data?.recentTrades || [];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <h1 className="text-2xl font-black">Welcome, {profile?.full_name?.split(' ')[0] || 'Buyer'} 👋</h1>
            <VerificationBadge status={profile?.verification_status} />
          </div>
          <p className="text-blue-200 text-sm max-w-xl">
            {profile?.business_name ? `${profile.business_name} • ` : ''}Direct sourcing from verified agricultural producers
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <Link to="/marketplace" className="btn-secondary bg-white/10 text-white border-white/20 hover:bg-white/20 text-sm">
            🌾 Explore Produce
          </Link>
          <Link to="/requirements/new" className="btn-primary bg-blue-500 hover:bg-blue-400 text-white font-bold text-sm shadow-md">
            + Post Requirement
          </Link>
        </div>
      </div>

      {/* Primary KPI Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatCard label="Active Requirements" value={stats.activeRequirements} icon="📋" />
          <StatCard label="Active Offers" value={stats.activeOffers || 0} icon="🤝" color="amber" />
          <StatCard label="Completed Trades" value={stats.completedPurchases || 0} icon="✅" color="emerald" />
          <StatCard label="Inquiries Sent" value={stats.totalInquiries} icon="📩" />
          <StatCard label="Saved Produce" value={stats.savedCount} icon="💚" />
          <StatCard label="Profile Setup" value={`${stats.profileCompletion}%`} icon="👤" />
        </div>
      )}

      {/* Matched Produce Recommendations / Smart Matching Engine */}
      <div className="card p-5 border-2 border-blue-100 bg-blue-50/40">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="p-1.5 bg-blue-600 text-white rounded-lg text-sm">🎯</span>
            <div>
              <h2 className="font-extrabold text-gray-900 text-base">Matched Produce Opportunities</h2>
              <p className="text-xs text-gray-600">Smart AI matching available harvest listings with your posted requirements</p>
            </div>
          </div>
          <Link to="/marketplace" className="text-xs font-semibold text-blue-700 hover:underline">
            View Full Marketplace &rarr;
          </Link>
        </div>

        {matches.length === 0 ? (
          <div className="text-center py-5 bg-white rounded-xl border border-blue-100 p-4">
            <p className="text-sm text-gray-600 mb-2">No active crop matches for your current requirements. Post specific requirements to get notified when farmers list corresponding harvests.</p>
            <Link to="/requirements/new" className="btn-secondary btn-sm">Post a New Requirement</Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {matches.slice(0, 6).map((m, idx) => (
              <div key={idx} className="bg-white rounded-xl p-4 border border-blue-200 shadow-sm flex flex-col justify-between hover:border-blue-400 transition-all">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="font-bold text-gray-900 text-sm">{m.listing.crop_name}</span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                      {m.score}% Match
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mb-1">
                    Farmer: <span className="font-semibold text-gray-800">{m.listing.farmer_name || 'Verified Producer'}</span> • {m.listing.location}
                  </p>
                  <p className="text-xs text-gray-700 font-medium mb-2">
                    ₹{Number(m.listing.expected_price).toLocaleString('en-IN')} {m.listing.price_unit} • {m.listing.quantity} {m.listing.unit}
                  </p>
                  <div className="flex flex-wrap gap-1 mb-3">
                    {m.reasons?.map((r, rIdx) => (
                      <span key={rIdx} className="text-[10px] bg-gray-100 text-gray-700 px-1.5 py-0.5 rounded">
                        ✓ {r}
                      </span>
                    ))}
                  </div>
                </div>
                <Link to={`/marketplace/${m.listing.id}`} className="btn-primary bg-blue-600 hover:bg-blue-500 btn-sm w-full text-center text-xs py-1.5">
                  View &amp; Propose Offer &rarr;
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Two Column Layout: Recent Deals & Active Requirements */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent Inquiries */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900">Recent Deals &amp; Negotiations</h2>
            <Link to="/buyer/inquiries" className="text-sm font-medium text-blue-600 hover:underline">View all</Link>
          </div>
          {!data?.recentInquiries?.length ? (
            <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm">No active negotiations yet. Send inquiries on marketplace listings to start negotiating.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {data.recentInquiries.map((i) => (
                <Link
                  key={i.id}
                  to={`/inquiries/${i.id}`}
                  className="flex items-center justify-between gap-3 p-3 bg-gray-50 hover:bg-blue-50/50 rounded-xl transition-colors border border-transparent hover:border-blue-200"
                >
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{i.farmer_name || 'Farmer Contact'}</p>
                    <p className="text-xs text-gray-500">{i.crop_name || 'Produce Trade'} · {timeAgo(i.created_at)}</p>
                  </div>
                  <StatusBadge status={i.status} size="sm" />
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Active Requirements List */}
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-gray-900">My Sourcing Requirements</h2>
            <Link to="/buyer/requirements" className="text-sm font-medium text-blue-600 hover:underline">View all</Link>
          </div>
          {!data?.activeRequirementsList?.length ? (
            <div className="text-center py-6 bg-gray-50 rounded-xl border border-dashed border-gray-200">
              <p className="text-gray-500 text-sm mb-2">No active requirements posted.</p>
              <Link to="/requirements/new" className="btn-primary btn-sm bg-blue-600">Post Requirement</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {data.activeRequirementsList.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-xl">
                  <div>
                    <p className="font-bold text-gray-900 text-sm">{r.crop_name}</p>
                    <p className="text-xs text-gray-600">
                      {r.quantity} {r.unit} • Max ₹{r.max_price || 'Negotiable'} {r.price_unit}
                    </p>
                  </div>
                  <Link to={`/requirements/${r.id}`} className="text-xs font-semibold text-blue-700 bg-white border border-gray-200 px-2.5 py-1 rounded-md hover:bg-gray-50">
                    View
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Saved Produce Section */}
      {data?.savedListings?.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-gray-900 text-base">Saved Produce Bookmarks</h2>
            <Link to="/buyer/saved" className="text-xs font-semibold text-blue-700 hover:underline">View All Saved &rarr;</Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.savedListings.map((l) => <CropCard key={l.id} listing={l} />)}
          </div>
        </div>
      )}

      {/* Completed Trades History */}
      {recentTrades.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-bold text-gray-900 text-base">Completed Purchase History</h2>
              <p className="text-xs text-gray-500">Verified agricultural trade transactions completed on FarmLink</p>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
              {recentTrades.length} Purchase{recentTrades.length > 1 ? 's' : ''} Completed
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
