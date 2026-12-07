/** The Commotion mark: a page that has clearly been through something. */
export function Logo() {
  return (
    <span className="cm-logo">
      <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
        <path
          d="M5 3 L24 2 L29 7 L28 29 L4 30 Z"
          fill="#fff"
          stroke="#191919"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M24 2 L23 8 L29 7" fill="none" stroke="#191919" strokeWidth="2" />
        <path
          d="M21 12 C18 9 11 10 11 17 C11 24 18 25 21 21"
          fill="none"
          stroke="#191919"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <path d="M23 15 L27 13 M23 18 L27 19 M22 23 L25 26" stroke="#e03e3e" strokeWidth="1.8" />
      </svg>
      <span className="cm-wordmark">Commotion</span>
    </span>
  )
}
