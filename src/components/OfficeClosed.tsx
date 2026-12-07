// Between workdays (chunk 5.1) the clock is stopped and the office is closed: no replies,
// claims, outreach, persona logins or file sales until morning. Shown where those buttons are.

export function OfficeClosed() {
  return (
    <p
      className="office-closed"
      role="status"
      style={{
        margin: '0.5rem 0',
        padding: '0.5rem 0.75rem',
        borderRadius: 8,
        background: '#f1f5f9',
        color: '#475569',
        fontSize: '0.9rem',
      }}
    >
      🌙 The office is closed until morning.
    </p>
  )
}
