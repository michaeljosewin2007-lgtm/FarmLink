export default function StatCard({ label, value, icon, color = 'brand' }) {
  return (
    <div className="card p-4 flex items-center gap-4">
      {icon && <span className="text-2xl">{icon}</span>}
      <div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5">{value}</p>
      </div>
    </div>
  );
}
