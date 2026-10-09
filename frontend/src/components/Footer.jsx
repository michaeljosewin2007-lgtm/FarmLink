import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="bg-white border-t border-gray-100 py-10 mt-auto">
      <div className="container-page flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="flex items-center gap-2">
          <svg className="w-6 h-6 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 20A7 7 0 0 1 4 13V8a4 4 0 0 1 4-4h4a7 7 0 0 1 7 7 7 7 0 0 1-7 7 4 4 0 0 1-1-.08" /><path d="M11 20v-5" /></svg>
          <span className="font-extrabold text-lg text-brand-800">FarmLink</span>
          <span className="text-xs text-gray-400 ml-2">Direct Farmer Marketplace</span>
        </div>
        <div className="flex flex-wrap gap-6 text-sm text-gray-500">
          <Link to="/marketplace" className="hover:text-brand-600">Marketplace</Link>
          <Link to="/requirements" className="hover:text-brand-600">Buyer Demand</Link>
          <Link to="/market-prices" className="hover:text-brand-600">Market Prices</Link>
          <Link to="/login" className="hover:text-brand-600">Sign In</Link>
        </div>
        <p className="text-xs text-gray-400">© 2026 FarmLink. Built for direct agricultural trade.</p>
      </div>
    </footer>
  );
}
