import { useEffect, useState } from 'react';
import { getAdminUsers, verifyFarmerAdmin, verifyBuyerAdmin, suspendUserAdmin, apiErrorMessage } from '../../services/api';
import Spinner from '../../components/Spinner';
import VerificationBadge from '../../components/VerificationBadge';
import ErrorBanner from '../../components/ErrorBanner';
import SuccessBanner from '../../components/SuccessBanner';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadUsers = () => {
    setLoading(true);
    getAdminUsers({})
      .then((res) => setUsers(res.data.users || []))
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadUsers(); }, []);

  async function handleVerify(user, newStatus) {
    setError(''); setSuccess('');
    try {
      if (user.role === 'FARMER') await verifyFarmerAdmin(user.id, newStatus);
      else await verifyBuyerAdmin(user.id, newStatus);
      setSuccess(`Verification updated to ${newStatus}`);
      loadUsers();
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  async function handleSuspend(user, suspend) {
    if (!window.confirm(`Are you sure you want to ${suspend ? 'suspend' : 'unsuspend'} user?`)) return;
    setError(''); setSuccess('');
    try {
      await suspendUserAdmin(user.user_id, suspend);
      setSuccess(`User ${suspend ? 'suspended' : 'unsuspended'}`);
      loadUsers();
    } catch (err) { setError(apiErrorMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">User Management & Verification</h1>
      <ErrorBanner message={error} />
      <SuccessBanner message={success} />

      {loading ? <Spinner /> : (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => (
                <tr key={`${u.role}-${u.id}`}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-gray-900">{u.full_name}</p>
                    <p className="text-xs text-gray-500">{u.email}</p>
                  </td>
                  <td className="px-4 py-3"><span className="badge bg-gray-100">{u.role}</span></td>
                  <td className="px-4 py-3"><VerificationBadge status={u.verification_status} size="sm" /></td>
                  <td className="px-4 py-3 text-right">
                    {u.verification_status !== 'VERIFIED' ? (
                      <button onClick={() => handleVerify(u, 'VERIFIED')} className="btn-primary btn-sm text-xs py-1 px-2 mr-2">Verify</button>
                    ) : (
                      <button onClick={() => handleVerify(u, 'UNVERIFIED')} className="btn-ghost btn-sm text-xs py-1 px-2 mr-2 text-gray-500">Unverify</button>
                    )}
                    <button onClick={() => handleSuspend(u, u.is_suspended !== 1)} className="btn-ghost btn-sm text-xs py-1 px-2 text-red-600">
                      {u.is_suspended === 1 ? 'Unsuspend' : 'Suspend'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
