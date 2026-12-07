/** The Threddit mark: a googly-eyed spool of thread, coming loose. */
export function Logo() {
  return (
    <span className="td-logo" aria-label="Threddit">
      <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <circle cx="20" cy="20" r="20" fill="#ff4500" />
        <rect x="11" y="8" width="18" height="4" rx="1.5" fill="#fff" />
        <rect x="11" y="28" width="18" height="4" rx="1.5" fill="#fff" />
        <rect x="14" y="12" width="12" height="16" fill="#ffd2bf" />
        <path d="M14 15h12M14 19h12M14 23h12" stroke="#ff4500" strokeWidth="1.3" />
        <circle cx="17.5" cy="19" r="2.6" fill="#fff" stroke="#222" strokeWidth="0.8" />
        <circle cx="22.5" cy="19" r="2.6" fill="#fff" stroke="#222" strokeWidth="0.8" />
        <circle cx="18.3" cy="19.4" r="1.1" fill="#222" />
        <circle cx="23.3" cy="19.4" r="1.1" fill="#222" />
        <path
          d="M26 25 C32 24 33 30 29 33 C26 35 30 37 33 36"
          stroke="#fff"
          strokeWidth="1.4"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
      <span className="td-wordmark" aria-hidden="true">
        threddit
      </span>
    </span>
  )
}
