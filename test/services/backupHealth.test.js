import { describe, it, expect } from 'vitest';
import { backupCause, bannerDue, UNSAVED_LIMIT_MS } from '../../src/services/backup/backupHealth.js';

const err = (name) => Object.assign(new Error(name), { name });
const T0 = 1_000_000;

describe('backupCause', () => {
  it('names the cause in a way base can act on', () => {
    expect(backupCause(null, 'prompt')).toBe('permission');
    expect(backupCause(null, 'denied')).toBe('blocked');
    expect(backupCause(err('NotAllowedError'))).toBe('blocked');
    expect(backupCause(err('SecurityError'))).toBe('blocked');
    expect(backupCause(err('NotFoundError'))).toBe('missing');
    expect(backupCause(err('QuotaExceededError'))).toBe('full');
    expect(backupCause(err('TypeError'))).toBe('other');
  });
});

describe('bannerDue', () => {
  const failing = { failing: true, failures: 1, unsavedSince: T0, downloadedSinceFailure: false, hiddenUntil: null };

  it('not on the first failure with fresh changes', () => {
    expect(bannerDue(failing, T0 + 1000)).toBe(false);
  });

  it('on the second failure in a row', () => {
    expect(bannerDue({ ...failing, failures: 2 }, T0 + 1000)).toBe(true);
  });

  it('when the oldest unsaved change is more than 5 minutes old', () => {
    expect(bannerDue(failing, T0 + UNSAVED_LIMIT_MS)).toBe(false);
    expect(bannerDue(failing, T0 + UNSAVED_LIMIT_MS + 1)).toBe(true);
  });

  it('never while the backup is working', () => {
    expect(bannerDue({ ...failing, failing: false, failures: 0 }, T0 + UNSAVED_LIMIT_MS * 3)).toBe(false);
  });

  it('a quiet stretch with nothing unsaved is not at risk', () => {
    expect(bannerDue({ ...failing, failures: 1, unsavedSince: null }, T0 + UNSAVED_LIMIT_MS * 3)).toBe(false);
  });

  it('after a download only new changes older than 5 minutes bring it back', () => {
    const afterDownload = { ...failing, failures: 4, downloadedSinceFailure: true, unsavedSince: null };
    expect(bannerDue(afterDownload, T0 + 60000)).toBe(false);
    expect(bannerDue({ ...afterDownload, unsavedSince: T0 }, T0 + 60000)).toBe(false);
    expect(bannerDue({ ...afterDownload, unsavedSince: T0 }, T0 + UNSAVED_LIMIT_MS + 1)).toBe(true);
  });

  it('hidden for 15 minutes, then back', () => {
    const hidden = { ...failing, failures: 3, hiddenUntil: T0 + 15 * 60000 };
    expect(bannerDue(hidden, T0 + 14 * 60000)).toBe(false);
    expect(bannerDue(hidden, T0 + 15 * 60000)).toBe(true);
  });
});
