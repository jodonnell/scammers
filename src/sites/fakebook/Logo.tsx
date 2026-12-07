/** The Fakebook wordmark: lowercase, friendly, with a thumbs-up that's crossing its fingers. */
export function Logo() {
  return (
    <span className="fb-logo" aria-label="Fakebook">
      <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
        <circle cx="20" cy="20" r="19" fill="#fff" />
        <text
          x="20"
          y="30"
          textAnchor="middle"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontWeight="700"
          fontSize="28"
          fill="#1b5fd1"
        >
          f
        </text>
        <circle cx="31" cy="9" r="6" fill="#ffcc4d" stroke="#1b5fd1" strokeWidth="1.5" />
        <text x="31" y="12" textAnchor="middle" fontSize="8" fill="#1b5fd1">
          ?
        </text>
      </svg>
      <span className="fb-wordmark" aria-hidden="true">
        fakebook
      </span>
    </span>
  )
}
