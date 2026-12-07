/** A cloud in a fake nose-and-mustache disguise. */
export function Logo() {
  return (
    <svg className="sf-logo" viewBox="0 0 64 44" aria-hidden="true">
      <path
        d="M16 40h34a12 12 0 0 0 1-24 15 15 0 0 0-28-5A11 11 0 0 0 8 22a9 9 0 0 0 8 18z"
        fill="#00a1e0"
      />
      <circle cx="25" cy="22" r="5" fill="none" stroke="#032d60" strokeWidth="2.4" />
      <circle cx="39" cy="22" r="5" fill="none" stroke="#032d60" strokeWidth="2.4" />
      <path d="M30 22h4" stroke="#032d60" strokeWidth="2.4" />
      <ellipse cx="32" cy="28" rx="3.2" ry="4" fill="#f2b48c" />
      <path d="M22 33c4-3 7-2 10 0 3-2 6-3 10 0-4 3-7 2-10 1-3 1-6 2-10-1z" fill="#3b2314" />
    </svg>
  )
}

/** Rocco, the Chief Motivation Officer: a raccoon in a headset. The mask is not a disguise. */
export function Mascot() {
  return (
    <svg className="sf-mascot" viewBox="0 0 80 80" aria-hidden="true">
      <path d="M14 22 8 6l18 10zM66 22l6-16-18 10z" fill="#6b6f76" />
      <ellipse cx="40" cy="44" rx="30" ry="27" fill="#9aa0a6" />
      <path
        d="M12 42c8-10 20-10 28-2 8-8 20-8 28 2-6 8-18 10-28 4-10 6-22 4-28-4z"
        fill="#2d2f33"
      />
      <circle cx="28" cy="42" r="5" fill="#fff" />
      <circle cx="52" cy="42" r="5" fill="#fff" />
      <circle cx="29" cy="43" r="2.4" fill="#111" />
      <circle cx="53" cy="43" r="2.4" fill="#111" />
      <ellipse cx="40" cy="58" rx="14" ry="10" fill="#e8eaed" />
      <ellipse cx="40" cy="54" rx="4" ry="3" fill="#111" />
      <path d="M34 61q6 5 12 0" stroke="#111" strokeWidth="2" fill="none" />
      <path d="M10 44a30 30 0 0 1 60 0" stroke="#032d60" strokeWidth="3" fill="none" />
      <rect x="5" y="40" width="8" height="12" rx="3" fill="#032d60" />
      <path d="M9 52q2 12 18 12" stroke="#032d60" strokeWidth="2.4" fill="none" />
      <circle cx="28" cy="64" r="2.6" fill="#00a1e0" />
    </svg>
  )
}
