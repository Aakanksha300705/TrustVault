export const TrustVaultLogo = ({ size = 34, className = '' }) => {
  const ringId = `tv-ring-${size}`;
  const fillId = `tv-fill-${size}`;

  return (
    <span className={`inline-flex items-center justify-center rounded-xl ${className}`.trim()}>
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={ringId} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6D28D9" />
            <stop offset="0.5" stopColor="#0EA5E9" />
            <stop offset="1" stopColor="#22D3EE" />
          </linearGradient>
          <radialGradient id={fillId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(24 24) rotate(90) scale(20)">
            <stop stopColor="#1E293B" />
            <stop offset="1" stopColor="#0B1120" />
          </radialGradient>
        </defs>

        <rect x="4" y="4" width="40" height="40" rx="12" fill={`url(#${fillId})`} stroke={`url(#${ringId})`} strokeWidth="2" />
        <circle cx="24" cy="24" r="10" stroke={`url(#${ringId})`} strokeWidth="2.5" />
        <circle cx="24" cy="24" r="2.6" fill="#22D3EE" />
        <path d="M24 14V10" stroke="#7DD3FC" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M34 24H38" stroke="#7DD3FC" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M24 34V38" stroke="#7DD3FC" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M14 24H10" stroke="#7DD3FC" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    </span>
  );
};
