export const LoadingState = ({ label = 'Loading...' }) => (
  <div className="rounded-xl border border-ds-border bg-ds-card p-6">
    <div className="space-y-3">
      <div className="ds-skeleton h-4 w-2/3 rounded" />
      <div className="ds-skeleton h-4 w-full rounded" />
      <div className="ds-skeleton h-4 w-5/6 rounded" />
    </div>
    <p className="mt-4 text-center text-sm text-slate-400">{label}</p>
  </div>
);
