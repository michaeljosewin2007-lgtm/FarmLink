export default function StatusBadge({ status, size = 'md' }) {
  const styles = {
    ACTIVE: 'bg-green-100 text-green-700',
    PAUSED: 'bg-amber-100 text-amber-700',
    SOLD: 'bg-gray-100 text-gray-700',
    REMOVED: 'bg-red-100 text-red-700',
    PENDING: 'bg-amber-100 text-amber-700',
    RESPONDED: 'bg-blue-100 text-blue-700',
    ACCEPTED: 'bg-green-100 text-green-700',
    DECLINED: 'bg-red-100 text-red-700',
    COMPLETED: 'bg-purple-100 text-purple-700',
    CLOSED: 'bg-gray-100 text-gray-600',
  };

  const cls = styles[status] || 'bg-gray-100 text-gray-600';
  const sizeCls = size === 'sm' ? 'text-[10px] px-2 py-0.5' : 'text-xs px-2.5 py-1';

  return <span className={`badge ${cls} ${sizeCls}`}>{status}</span>;
}
