export const EmptyState = ({ title = 'No data', description = 'Nothing to show yet.' }) => (
  <div className="rounded-xl border border-ds-border bg-ds-card p-8 text-center">
    <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-ds-accent to-ds-accentLight text-2xl text-white shadow-lg shadow-blue-900/30">
      🔍
    </div>
    <p className="text-base font-semibold text-slate-100">{title}</p>
    <p className="mt-2 text-sm text-slate-400">{description}</p>
  </div>
);
