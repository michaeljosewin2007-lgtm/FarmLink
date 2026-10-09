import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { browseRequirements } from '../services/api';
import RequirementCard from '../components/RequirementCard';
import Spinner from '../components/Spinner';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth.jsx';

const CATEGORIES = ['Grains', 'Vegetables', 'Fruits', 'Oilseeds', 'Other'];

export default function Requirements() {
  const { user } = useAuth();
  const [reqs, setReqs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ q: '', category: '', location: '' });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const fetchReqs = useCallback((f, p) => {
    setLoading(true);
    const cleaned = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== ''));
    browseRequirements({ ...cleaned, page: p, page_size: 9 })
      .then((r) => {
        setReqs(r.data.requirements || []);
        setTotal(r.data.total || 0);
        setTotalPages(r.data.totalPages || 1);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchReqs(filters, page); }, [page]);

  function handleSubmit(e) {
    e.preventDefault();
    setPage(1);
    fetchReqs(filters, 1);
  }

  return (
    <div className="container-page py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Buyer Requirements</h1>
          <p className="text-gray-500 text-sm mt-1">See what wholesale buyers and businesses need right now.</p>
        </div>
        {user?.role === 'BUYER' && (
          <Link to="/requirements/new" className="btn-primary">+ Post Requirement</Link>
        )}
        {!user && (
          <Link to="/register" className="btn-primary">Post a Requirement</Link>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 mb-6">
        <input className="input flex-1" placeholder="Search crop or keyword..." value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
        <select className="input sm:w-44" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value })}>
          <option value="">Any category</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input className="input sm:w-44" placeholder="Location..." value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })} />
        <button type="submit" className="btn-primary">Search</button>
      </form>

      {loading ? <Spinner /> : reqs.length === 0 ? (
        <EmptyState title="No requirements found" description="Try adjusting your search or post a new requirement." />
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-4">{total} requirement{total !== 1 ? 's' : ''} active</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {reqs.map((r) => <RequirementCard key={r.id} req={r} />)}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8">
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} className="btn-secondary btn-sm disabled:opacity-40">Previous</button>
              <span className="text-sm text-gray-600 px-2">Page {page} of {totalPages}</span>
              <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="btn-secondary btn-sm disabled:opacity-40">Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
