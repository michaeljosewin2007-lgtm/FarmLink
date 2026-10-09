export default function MarketPrices() {
  return (
    <div className="container-page py-8">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-3 mb-2">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Reference Market Prices</h1>
          <span className="badge bg-amber-100 text-amber-700">Sample Reference Data</span>
        </div>
        <p className="text-gray-500 text-sm mb-8">
          Reference mandi indicators to help farmers and buyers make informed selling decisions.
        </p>

        <div className="grid sm:grid-cols-2 gap-4 mb-8">
          {[
            { crop: 'Paddy (Swarna)', price: '₹2,200–2,500', unit: 'per quintal', loc: 'Thanjavur, TN' },
            { crop: 'Tomato', price: '₹800–1,500', unit: 'per quintal', loc: 'Kolar, KA' },
            { crop: 'Onion (Red)', price: '₹1,200–1,800', unit: 'per quintal', loc: 'Nashik, MH' },
            { crop: 'Banana (Cavendish)', price: '₹1,000–1,400', unit: 'per quintal', loc: 'Jalgaon, MH' },
            { crop: 'Groundnut', price: '₹5,000–5,800', unit: 'per quintal', loc: 'Rajkot, GJ' },
            { crop: 'Coconut', price: '₹9–14', unit: 'per piece', loc: 'Coimbatore, TN' },
          ].map((item) => (
            <div key={item.crop} className="card p-4">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-semibold text-gray-900">{item.crop}</h3>
                <span className="badge bg-gray-100 text-gray-500 text-xs">Mandi Range</span>
              </div>
              <p className="text-xl font-bold text-brand-700">{item.price}</p>
              <p className="text-xs text-gray-500">{item.unit} · {item.loc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
