import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { searchListings, browseRequirements } from '../services/api';
import CropCard from '../components/CropCard';
import RequirementCard from '../components/RequirementCard';
import Spinner from '../components/Spinner';

const TRADE_FLOW = [
  { icon: '🌱', step: 'Harvest', label: 'Farmer harvests produce', desc: 'Fresh agricultural harvest is ready at the farm.' },
  { icon: '📋', step: 'List', label: 'List Produce on FarmLink', desc: 'Publish crop with photos, quantity, grade, and asking price.' },
  { icon: '📊', step: 'Mandi Price Intel', label: 'Market Price Guidance', desc: 'Check reference APMC mandi rates for informed pricing decisions.' },
  { icon: '🎯', step: 'Smart Matching', label: 'AI-Matched Buyer', desc: 'FarmLink matches your produce with verified buyer requirements.' },
  { icon: '💬', step: 'Inquiry & Chat', label: 'Direct Negotiation', desc: 'Buyer contacts farmer. Chat directly without brokers or middlemen.' },
  { icon: '🤝', step: 'Offer & Accept', label: 'Structured Offers', desc: 'Submit price offers, counter-offers, and accept terms digitally.' },
  { icon: '🤝', step: 'Direct Arrangements', label: 'Agree Directly', desc: 'Discuss payment, pickup, transport, and delivery directly in chat.' },
  { icon: '⭐', step: 'Review', label: 'Build Trade Reputation', desc: 'Completed trades build verified trust scores for both parties.' },
];

const FARMER_FEATURES = [
  { icon: '🌾', title: 'Direct Buyer Access', desc: 'Bypass mandis and brokers — sell directly to mills, retailers, hotels, and exporters.' },
  { icon: '📊', title: 'Reference Mandi Prices', desc: 'Compare your asking price with APMC mandi reference ranges before listing.' },
  { icon: '🎯', title: 'Matched Buyer Demand', desc: 'FarmLink automatically shows you buyer requirements that match your harvest.' },
  { icon: '📱', title: 'Mobile-First Interface', desc: 'List produce, share crop photos, and negotiate directly from your smartphone.' },
];

const BUYER_FEATURES = [
  { icon: '✅', title: 'Verified Producers', desc: 'Every farmer profile can be verified. Buy with confidence from authenticated sources.' },
  { icon: '🔎', title: 'Advanced Sourcing Search', desc: 'Filter produce by crop, district, quality grade, farming method, and harvest date.' },
  { icon: '📋', title: 'Post Requirements', desc: 'Publish your sourcing needs and let farmers bring competitive offers to you.' },
  { icon: '🤝', title: 'Structured Negotiations', desc: 'Digital structured offer cards and counter-offers — no ambiguous verbal deals.' },
];

export default function Home() {
  const [featured, setFeatured] = useState([]);
  const [requirements, setRequirements] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      searchListings({ page_size: 6, sort: 'recent' }),
      browseRequirements({ page_size: 3 }),
    ]).then(([l, r]) => {
      setFeatured(l.data.listings || []);
      setRequirements(r.data.requirements || []);
    }).finally(() => setLoading(false));
  }, []);

  return (
    <div>
      {/* ✅ HERO - From Harvest to Market */}
      <section className="relative bg-gradient-to-br from-brand-900 via-emerald-900 to-green-800 overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 70% 50%, #4ade80 0%, transparent 60%), radial-gradient(circle at 20% 80%, #86efac 0%, transparent 50%)' }} />
        <div className="container-page py-16 md:py-28 grid md:grid-cols-2 gap-10 items-center relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/15 text-emerald-200 text-xs font-bold px-3 py-1.5 rounded-full mb-6 backdrop-blur border border-white/20">
              🇮🇳 India's Agricultural Trade Platform
            </div>
            <h1 className="text-4xl md:text-6xl font-black text-white leading-tight">
              From Harvest<br />
              <span className="text-emerald-300">to Market.</span>
            </h1>
            <p className="mt-5 text-lg text-emerald-100 max-w-xl leading-relaxed">
              FarmLink connects <strong className="text-white">farmers</strong> with verified <strong className="text-white">wholesale buyers</strong> — with real market price intelligence, smart crop matching, and zero commission direct negotiations.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link to="/marketplace" className="btn bg-emerald-400 hover:bg-emerald-300 text-gray-900 font-black px-8 py-3 text-base shadow-lg">
                Explore Fresh Produce 🌾
              </Link>
              <Link to="/register" className="btn border-2 border-white/30 text-white hover:bg-white/10 font-bold px-8 py-3 text-base backdrop-blur">
                List Your Crop
              </Link>
            </div>
            <p className="mt-4 text-[11px] text-emerald-300 italic">
              Reference market prices shown for transparency — FarmLink does not charge commissions.
            </p>
          </div>

          {/* Trade Flow Visual */}
          <div className="relative hidden md:block">
            <div className="grid grid-cols-2 gap-3">
              {TRADE_FLOW.slice(0, 4).map((step) => (
                <div key={step.step} className="bg-white/10 backdrop-blur border border-white/15 rounded-2xl p-4 text-white">
                  <div className="text-2xl mb-2">{step.icon}</div>
                  <p className="text-xs font-black text-emerald-200 uppercase tracking-wider mb-0.5">{step.step}</p>
                  <p className="text-sm font-bold">{step.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ✅ TRADE FLOW — FROM HARVEST TO MARKET */}
      <section className="container-page py-16">
        <div className="text-center mb-10">
          <h2 className="text-3xl md:text-4xl font-black text-gray-900">The Complete Trade Journey</h2>
          <p className="text-gray-600 mt-2 max-w-2xl mx-auto">FarmLink helps farmers and buyers connect, chat, negotiate, and record agreed deal terms. Both parties arrange payment and logistics directly.</p>
        </div>

        <div className="relative">
          {/* Flow connector */}
          <div className="hidden md:block absolute top-8 left-8 right-8 h-0.5 bg-gradient-to-r from-brand-200 via-brand-400 to-emerald-400 z-0" />

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4 relative z-10">
            {TRADE_FLOW.map((step, idx) => (
              <div key={step.step} className="flex flex-col items-center text-center group">
                <div className="w-14 h-14 rounded-2xl bg-white border-2 border-brand-200 shadow-sm flex items-center justify-center text-2xl mb-3 group-hover:border-brand-500 group-hover:shadow-md transition-all">
                  {step.icon}
                </div>
                <span className="text-[10px] font-black text-brand-700 uppercase tracking-wider">{String(idx + 1).padStart(2, '0')}</span>
                <p className="text-xs font-bold text-gray-900 mt-0.5">{step.step}</p>
                <p className="text-[10px] text-gray-500 mt-0.5 hidden lg:block">{step.desc.slice(0, 40)}...</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ✅ TWO-SIDED PLATFORM — For Farmers & For Buyers */}
      <section className="bg-gradient-to-br from-gray-50 to-slate-100 py-16">
        <div className="container-page">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-black text-gray-900">Built for Both Sides of Agricultural Trade</h2>
            <p className="text-gray-600 mt-2">Whether you grow food or source it — FarmLink is designed for you.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {/* Farmer Side */}
            <div className="bg-gradient-to-br from-emerald-700 to-green-900 rounded-3xl p-8 text-white shadow-lg">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-4xl">👨‍🌾</span>
                <div>
                  <h3 className="text-2xl font-black">For Farmers</h3>
                  <p className="text-emerald-200 text-sm">Grow More, Earn More — Direct</p>
                </div>
              </div>
              <div className="space-y-4 mb-8">
                {FARMER_FEATURES.map((f) => (
                  <div key={f.title} className="flex items-start gap-3">
                    <span className="text-xl flex-shrink-0 mt-0.5">{f.icon}</span>
                    <div>
                      <p className="font-bold text-sm">{f.title}</p>
                      <p className="text-emerald-100 text-xs mt-0.5 leading-relaxed">{f.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/register" className="btn bg-white text-emerald-900 hover:bg-emerald-50 font-black w-full text-center block">
                🌾 Start Selling Your Harvest
              </Link>
            </div>

            {/* Buyer Side */}
            <div className="bg-gradient-to-br from-blue-700 to-indigo-900 rounded-3xl p-8 text-white shadow-lg">
              <div className="flex items-center gap-3 mb-6">
                <span className="text-4xl">🏢</span>
                <div>
                  <h3 className="text-2xl font-black">For Buyers</h3>
                  <p className="text-blue-200 text-sm">Source Direct. Pay Fair. Trust Verified.</p>
                </div>
              </div>
              <div className="space-y-4 mb-8">
                {BUYER_FEATURES.map((f) => (
                  <div key={f.title} className="flex items-start gap-3">
                    <span className="text-xl flex-shrink-0 mt-0.5">{f.icon}</span>
                    <div>
                      <p className="font-bold text-sm">{f.title}</p>
                      <p className="text-blue-100 text-xs mt-0.5 leading-relaxed">{f.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
              <Link to="/marketplace" className="btn bg-white text-blue-900 hover:bg-blue-50 font-black w-full text-center block">
                🔍 Explore Fresh Produce Listings
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ✅ FEATURED PRODUCE */}
      <section className="container-page py-16">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl md:text-3xl font-black text-gray-900">Fresh Produce Available Now</h2>
            <p className="text-gray-500 text-sm mt-1">Direct from farms. Verified producers. Transparent pricing.</p>
          </div>
          <Link to="/marketplace" className="text-brand-700 font-bold text-sm hover:underline">View all &rarr;</Link>
        </div>
        {loading ? <Spinner /> : (
          featured.length === 0
            ? <p className="text-gray-500 text-center py-10">No listings yet — be the first farmer to publish your harvest!</p>
            : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {featured.map((l) => <CropCard key={l.id} listing={l} />)}
              </div>
            )
        )}
      </section>

      {/* Buyer Requirements Demand Board */}
      {requirements.length > 0 && (
        <section className="bg-gray-50 py-16">
          <div className="container-page">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h2 className="text-2xl md:text-3xl font-black text-gray-900">Active Buyer Sourcing Needs</h2>
                <p className="text-gray-500 text-sm mt-1">Farmers — respond directly with your available harvest.</p>
              </div>
              <Link to="/requirements" className="text-brand-700 font-bold text-sm hover:underline">View all &rarr;</Link>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {requirements.map((r) => <RequirementCard key={r.id} req={r} />)}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="bg-gradient-to-r from-brand-800 to-emerald-900 text-white py-16">
        <div className="container-page text-center">
          <h2 className="text-3xl md:text-4xl font-black mb-3">Start Direct Agricultural Trade Today</h2>
          <p className="text-emerald-200 max-w-xl mx-auto mb-8">
            Join farmers and buyers across India using FarmLink for transparent, direct, commission-free agricultural trade.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/register" className="btn bg-emerald-400 hover:bg-emerald-300 text-gray-900 font-black px-8 py-3 shadow-lg">
              Create Free Account
            </Link>
            <Link to="/marketplace" className="btn border-2 border-white/30 text-white hover:bg-white/10 font-bold px-8 py-3">
              Browse Marketplace
            </Link>
          </div>
          <p className="mt-5 text-[11px] text-emerald-300 italic">
            FarmLink displays reference market data only. Actual trade prices are negotiated between farmers and buyers.
          </p>
        </div>
      </section>
    </div>
  );
}
