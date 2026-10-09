import { useEffect, useState } from 'react';
import { getAdminReports, resolveReportAdmin, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import ErrorBanner from '../../components/ErrorBanner';
import SuccessBanner from '../../components/SuccessBanner';

export default function AdminReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadReports = () => {
    setLoading(true);
    getAdminReports()
      .then((res) => setReports(res.data.reports || []))
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadReports(); }, []);

  async function handleResolve(id, status) {
    try {
      await resolveReportAdmin(id, status);
      setSuccess(`Report marked as ${status}`);
      loadReports();
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">User Reports & Moderation</h1>
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {loading ? <Spinner /> : reports.length === 0 ? (
        <div className="card p-12 text-center text-gray-500">No open reports at this time.</div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="card p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-gray-900">{r.target_type} #{r.target_id}</p>
                <p className="text-sm text-gray-600">{r.reason}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleResolve(r.id, 'ACTION_TAKEN')} className="btn-primary btn-sm text-xs py-1 px-2">Take Action</button>
                <button onClick={() => handleResolve(r.id, 'DISMISSED')} className="btn-ghost btn-sm text-xs py-1 px-2">Dismiss</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
