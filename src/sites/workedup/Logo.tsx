/** The WorkedUP wordmark: "Worked" plus a blue "UP" badge breaking a nervous sweat. */
export function Logo() {
  return (
    <span className="wu-logo" aria-label="WorkedUP">
      <span className="wu-logo-word" aria-hidden="true">
        Worked
      </span>
      <span className="wu-logo-badge" aria-hidden="true">
        UP
        <svg className="wu-logo-sweat" viewBox="0 0 10 14" aria-hidden="true">
          <path d="M5 0 C5 0 0 7 0 9.5 A5 5 0 0 0 10 9.5 C10 7 5 0 5 0 Z" fill="#7fc4fd" />
        </svg>
      </span>
    </span>
  )
}
