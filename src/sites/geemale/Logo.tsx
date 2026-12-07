/** The GeeMale wordmark: an envelope wearing a magnificent mustache. */
export function Logo() {
  return (
    <span className="gm-logo">
      <svg viewBox="0 0 40 30" width="40" height="30" aria-hidden="true">
        <rect
          x="1"
          y="2"
          width="38"
          height="26"
          rx="3"
          fill="#fff"
          stroke="#d93025"
          strokeWidth="2"
        />
        <path d="M2 4 L20 17 L38 4" fill="none" stroke="#d93025" strokeWidth="3" />
        <path
          d="M20 20 C17 17 12 17 9 20 C7 22 4 22 3 20 C4 25 10 26 14 24 C17 23 19 22 20 21 C21 22 23 23 26 24 C30 26 36 25 37 20 C36 22 33 22 31 20 C28 17 23 17 20 20 Z"
          fill="#3c2415"
        />
      </svg>
      <span className="gm-wordmark">
        Gee<span>Male</span>
      </span>
    </span>
  )
}
