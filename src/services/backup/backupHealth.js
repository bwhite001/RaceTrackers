/**
 * When base should be told the file backup isn't working. A failed backup loses
 * no race data (it is all still in the browser) — only the safety copy — so the
 * warning is gold and never interrupts a call.
 */
export const RETRY_MS = 60 * 1000;               // while failing, try again every minute
export const UNSAVED_LIMIT_MS = 5 * 60 * 1000;   // changes left out of the file this long → banner
export const HIDE_MS = 15 * 60 * 1000;           // "Hide for 15 min"

/**
 * Why the file couldn't be written, as something base can act on:
 * 'permission' (Chrome needs an Allow tap), 'blocked' (access refused — choose the
 * folder again), 'missing' (folder moved or deleted), 'full' (out of space), 'other'.
 */
export function backupCause(error, permission) {
  if (permission === 'prompt') return 'permission';
  if (permission === 'denied') return 'blocked';
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError': return 'blocked';
    case 'NotFoundError': return 'missing';
    case 'QuotaExceededError': return 'full';
    default: return 'other';
  }
}

/**
 * Show the banner? While failing: on the second failure in a row, or once the oldest
 * change not in the file is over 5 minutes old. After a download (a copy base has in
 * hand) only the 5-minute rule applies, until the file works again. Never while hidden.
 * Timed on unsaved changes, not backup age: a quiet stretch has nothing at risk.
 */
export function bannerDue({ failing, failures, unsavedSince, downloadedSinceFailure, hiddenUntil }, now) {
  if (!failing) return false;
  if (hiddenUntil != null && now < hiddenUntil) return false;
  const stale = unsavedSince != null && now - unsavedSince > UNSAVED_LIMIT_MS;
  return stale || (!downloadedSinceFailure && failures >= 2);
}
