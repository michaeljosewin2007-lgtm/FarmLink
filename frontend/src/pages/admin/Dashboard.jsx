import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAdminStats, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import StatCard from '../../components/StatCard';
import ErrorBanner from '../../components/ErrorBanner';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getAdminStats()
      .then((res) => setStats(res.data))
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-16 flex justify-center"><Spinner /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin Control Center</h1>
          <p className="text-sm text-gray-500 mt-0.5">Platform overview, user verification, and marketplace moderation</p>
        </div>
      </div>

      <ErrorBanner message={error} />

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Registered Farmers" value={stats.totalFarmers} icon="🌾" />
          <StatCard label="Registered Buyers" value={stats.totalBuyers} icon="🛒" />
          <StatCard label="Active Listings" value={stats.activeListings} icon="📦" />
          <StatCard label="Active Requirements" value={stats.activeRequirements} icon="📋" />
          <StatCard label="Pending Verifications" value={stats.pendingVerifications} icon="⏳" color="amber" />
          <StatCard label="Completed Connections" value={stats.completedConnections} icon="🤝" color="green" />
        </div>
      )}
    </div>
  );
}
