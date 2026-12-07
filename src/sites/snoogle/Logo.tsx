/** The Snoogle wordmark: the two o's are a pair of eyes, peeking at somebody's business. */
export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`sn-logo ${small ? 'sn-logo-small' : ''}`} aria-label="Snoogle">
      <span className="sn-l1" aria-hidden="true">
        S
      </span>
      <span className="sn-l2" aria-hidden="true">
        n
      </span>
      <span className="sn-eye" aria-hidden="true">
        <span className="sn-pupil" />
      </span>
      <span className="sn-eye sn-eye-r" aria-hidden="true">
        <span className="sn-pupil" />
      </span>
      <span className="sn-l3" aria-hidden="true">
        g
      </span>
      <span className="sn-l4" aria-hidden="true">
        l
      </span>
      <span className="sn-l5" aria-hidden="true">
        e
      </span>
    </span>
  )
}
