export default function StarRating({ rating }) {
  const r = Math.round(Number(rating) || 0);
  return (
    <div className="flex items-center text-amber-400 text-sm">
      {[1, 2, 3, 4, 5].map((s) => (
        <span key={s} className={s <= r ? 'text-amber-400' : 'text-gray-300'}>★</span>
      ))}
    </div>
  );
}
