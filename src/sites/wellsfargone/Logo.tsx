/** A stagecoach wheel that has clearly come off the stagecoach. */
export function Logo() {
  return (
    <svg className="wf-logo" viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" rx="4" fill="#ffcd41" />
      <g transform="rotate(-18 20 21)" stroke="#8c1414" strokeWidth="2.2" fill="none">
        <circle cx="20" cy="21" r="12" />
        <circle cx="20" cy="21" r="2.6" fill="#8c1414" />
        <path d="M20 9v24M8 21h24M11.5 12.5l17 17M28.5 12.5l-17 17" />
      </g>
      <path d="M31 34c2-1 4-1 6 0" stroke="#8c1414" strokeWidth="1.6" fill="none" />
    </svg>
  )
}
