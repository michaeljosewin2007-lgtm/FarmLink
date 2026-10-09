function formatNumber(value) {
  return Number(value).toLocaleString('en-IN');
}

function formatDate(value) {
  if (!value) return '—';
  return new Date(value.replace(' ', 'T')).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function TradeAgreement({ agreement }) {
  if (!agreement) return null;
  return (
    <section className="card border-2 border-brand-200 bg-white p-5" aria-label="Agreed deal details">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-black text-gray-900">📜 Agreed Deal</h2>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-bold text-gray-500">#{agreement.transactionId}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
        <div><p className="text-[11px] text-gray-500">Crop</p><p className="font-bold text-gray-900">{agreement.crop}</p></div>
        <div><p className="text-[11px] text-gray-500">Quantity</p><p className="font-bold text-gray-900">{agreement.quantity} {agreement.unit}</p></div>
        <div><p className="text-[11px] text-gray-500">Agreed price</p><p className="font-bold text-gray-900">₹{formatNumber(agreement.agreedPrice)} {agreement.priceUnit}</p></div>
        <div><p className="text-[11px] text-gray-500">Total value</p><p className="font-extrabold text-brand-800">₹{formatNumber(agreement.totalAmount)}</p></div>
        <div><p className="text-[11px] text-gray-500">Quality</p><p className="font-bold text-gray-900">{agreement.qualityGrade || '—'}</p></div>
        <div><p className="text-[11px] text-gray-500">Agreed on</p><p className="font-bold text-gray-900">{formatDate(agreement.agreedAt)}</p></div>
        {agreement.deliveryDate && (
          <div className="col-span-2"><p className="text-[11px] text-gray-500">Delivery date agreed in offer</p><p className="font-bold text-gray-900">{formatDate(agreement.deliveryDate)}</p></div>
        )}
      </div>
    </section>
  );
}
