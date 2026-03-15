export const Card = ({ title, action, children }) => (
  <div className="ds-card gradient-ring rounded-xl border border-ds-border bg-ds-card p-5">
    {(title || action) && (
      <div className="mb-4 flex items-center justify-between">
        {title ? <h3 className="text-base font-semibold text-slate-100 drop-shadow-[0_0_10px_rgba(37,99,235,0.18)]">{title}</h3> : <span />}
        {action}
      </div>
    )}
    {children}
  </div>
);
