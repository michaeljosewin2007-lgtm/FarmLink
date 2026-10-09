export default function VerificationBadge({ status, size = 'md' }) {
  if (!status || status === 'UNVERIFIED') {
    return <span className={`badge-unverified ${size === 'sm' ? 'text-[10px] px-2 py-0.5' : ''}`}>Unverified</span>;
  }
  if (status === 'PENDING_VERIFICATION') {
    return <span className={`badge-pending ${size === 'sm' ? 'text-[10px] px-2 py-0.5' : ''}`}>Pending</span>;
  }
  return (
    <span className={`badge-verified ${size === 'sm' ? 'text-[10px] px-2 py-0.5' : ''}`}>
      <svg className="w-3 h-3 fill-current" viewBox="0 0 20 20">
        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
      </svg>
      Verified
    </span>
  );
}
