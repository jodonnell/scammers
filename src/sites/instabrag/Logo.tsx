/** The InstaBrag mark: a camera with a little crown on it, because of course it has one. */
export function Logo() {
  return (
    <span className="ib-logo" aria-label="InstaBrag">
      <svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
        <defs>
          <linearGradient id="ib-grad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#ffb347" />
            <stop offset="0.45" stopColor="#f0457b" />
            <stop offset="1" stopColor="#7a3cf0" />
          </linearGradient>
        </defs>
        <rect x="3" y="9" width="34" height="28" rx="9" fill="url(#ib-grad)" />
        <circle cx="20" cy="23" r="7.5" fill="none" stroke="#fff" strokeWidth="2.6" />
        <circle cx="30" cy="15.5" r="1.8" fill="#fff" />
        <path d="M12 9 L14 2 L18 6 L20 1 L22 6 L26 2 L28 9 Z" fill="#ffd23f" stroke="#e0a800" />
      </svg>
      <span className="ib-wordmark" aria-hidden="true">
        InstaBrag
      </span>
    </span>
  )
}
