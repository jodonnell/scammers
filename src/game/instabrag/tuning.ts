// Every number behind InstaBrag's suspicious-login meter (chunk 3.2), in one place. The meter is
// per persona, lives only in host state, and never reaches a view (only vague warnings do).
//
// Player B runs the personas from the burner phone on their desk, so B's logins are free. Anyone
// else switching into a persona logs in "from a new device": each login costs a chunk, staying
// logged in keeps costing, and the meter only drains slowly while nobody else is logged in.

const MINUTE = 60_000

export const LOGIN_TUNING = {
  /** The meter's top. Reaching it locks the persona for good. */
  max: 100,
  /** Each login (switch into a persona) from an unrecognized device. */
  perLogin: 35,
  /** Per game minute while someone is logged in from an unrecognized device. */
  perMinuteLoggedIn: 5,
  /** Per game minute it drains while nobody is logged in from an unrecognized device. */
  decayPerMinute: 3,
  minuteMs: MINUTE,
  /**
   * Every login from an unrecognized device emails the shared inbox ("New login…"), so Player B
   * can always catch it. On top of that, "Unusual activity" emails go out as the meter crosses
   * these (one each, re-armed once the meter drains back below). With the numbers above: a
   * second login (or seven minutes logged in) is "unusual", and a third login locks her.
   */
  warnAt: [70] as const,
} as const
