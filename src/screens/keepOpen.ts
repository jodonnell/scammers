/** Who keeps which tab open: the host's first tab runs the game clock. */
export function keepOpenLine(isHost: boolean, isMainTab: boolean): string {
  if (isHost && isMainTab) {
    return "Keep this tab open: you're the host, so it runs the game clock. Close it and the workday ends for both of you."
  }
  if (isHost) {
    return 'Keep your first tab (the one you hosted from) open: it runs the game clock. Close it and the workday ends for both of you.'
  }
  return isMainTab
    ? "Keep this tab open: it's your line to the host."
    : "Keep your first tab (the one you joined from) open: it's your line to the host."
}
