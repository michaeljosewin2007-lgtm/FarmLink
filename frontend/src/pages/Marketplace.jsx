import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { searchListings } from '../services/api';
import CropCard from '../components/CropCard';
import Spinner from '../components/Spinner';
import EmptyState from '../components/EmptyState';

const CATEGORIES = ['Grains', 'Vegetables', 'Fruits', 'Oilseeds', 'Other'];
const QUALITIES = ['Grade A', 'Grade B', 'Grade C'];
const SORTS = [
  { value: 'recent', label: 'Recently listed' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'harvest_soon', label: 'Harvest date: Soonest' },
  { value: 'location', label: 'Location (A-Z)' },
];

export default function Marketplace() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({
    q: params.get('q') || '',
    category: params.get('category') || '',
    location: params.get('location') || '',
    quality: params.get('quality') || '',
    min_price: params.get('min_price') || '',
    max_price: params.get('max_price') || '',
    min_quantity: params.get('min_quantity') || '',
    sort: params.get('sort') || 'recent',
  });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState({ listings: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  const runSearch = useCallback((f, p) => {
    setLoading(true);
    const cleaned = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null));
    searchListings({ ...cleaned, page: p, page_size: 12 })
      .then((res) => setResult(res.data))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { runSearch(filters, page); }, [page]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    runSearch(filters, 1);
  }

  function updateFilter(key, value) {
    setFilters((f) => ({ ...f, [key]: value }));
  }

  function applyFilters() {
    setPage(1);
    runSearch(filters, 1);
    setShowFilters(false);
  }

  function clearFilters() {
    const cleared = { q: filters.q, category: '', location: '', quality: '', min_price: '', max_price: '', min_quantity: '', sort: 'recent' };
    setFilters(cleared);
    setPage(1);
    runSearch(cleared, 1);
  }

  return (
    <div className="container-page py-8">
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Crop Marketplace</h1>
        <p className="text-gray-500 mt-1 text-sm">Discover and buy fresh produce directly from verified farmers across India.</p>
      </div>

      <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <svg className="w-5 h-5 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" /></svg>
          <input className="input pl-11" placeholder="Search crop name, location, or variety..." value={filters.q} onChange={(e) => updateFilter('q', e.target.value)} />
        </div>
        <button type="button" onClick={() => setShowFilters((v) => !v)} className="btn-secondary sm:w-auto">
          Filters
        </button>
        <select className="input sm:w-56" value={filters.sort} onChange={(e) => updateFilter('sort', e.target.value)}>
          {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <button type="submit" className="btn-primary sm:w-auto">Search</button>
      </form>

      {showFilters && (
        <div className="card p-5 mb-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 bg-brand-50/50">
          <div>
            <label className="label">Category</label>
            <select className="input" value={filters.category} onChange={(e) => updateFilter('category', e.target.value)}>
              <option value="">Any category</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Location</label>
            <input className="input" placeholder="e.g. Thanjavur" value={filters.location} onChange={(e) => updateFilter('location', e.target.value)} />
          </div>
          <div>
            <label className="label">Quality grade</label>
            <select className="input" value={filters.quality} onChange={(e) => updateFilter('quality', e.target.value)}>
              <option value="">Any quality</option>
              {QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Min quantity</label>
            <input type="number" min="0" className="input" value={filters.min_quantity} onChange={(e) => updateFilter('min_quantity', e.target.value)} />
          </div>
          <div>
            <label className="label">Min price (₹)</label>
            <input type="number" min="0" className="input" value={filters.min_price} onChange={(e) => updateFilter('min_price', e.target.value)} />
          </div>
          <div>
            <label className="label">Max price (₹)</label>
            <input type="number" min="0" className="input" value={filters.max_price} onChange={(e) => updateFilter('max_price', e.target.value)} />
          </div>
          <div className="lg:col-span-2 flex items-end gap-3">
            <button type="button" onClick={applyFilters} className="btn-primary flex-1">Apply Filters</button>
            <button type="button" onClick={clearFilters} className="btn-ghost">Clear</button>
          </div>
        </div>
      )}

      {loading ? <Spinner /> : result.listings.length === 0 ? (
        <EmptyState title="No crops found matching your search" description="Try adjusting your filters or search for a different produce keyword." />
      ) : (
        <>
          <p className="text-sm text-gray-500 mb-4">{result.total} listing{result.total !== 1 ? 's' : ''} available</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {result.listings.map((l) => <CropCard key={l.id} listing={l} />)}
          </div>
          {result.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-10">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-secondary btn-sm disabled:opacity-40">Previous</button>
              <span className="text-sm text-gray-600 px-2">Page {page} of {result.totalPages}</span>
              <button disabled={page >= result.totalPages} onClick={() => setPage((p) => p + 1)} className="btn-secondary btn-sm disabled:opacity-40">Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
