export default function EmptyState({ title, description, action }) {
  return (
    <div className="card p-12 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-full bg-brand-50 text-brand-600 flex items-center justify-center mb-4">
        🌾
      </div>
      <h3 className="font-bold text-gray-900 text-lg">{title}</h3>
      {description && <p className="text-sm text-gray-500 mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
