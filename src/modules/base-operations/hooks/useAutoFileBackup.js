import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Dexie from 'dexie';
import db from '../../../shared/services/database/schema.js';
import TimeUtils from '../../../services/timeUtils.js';
import { createBackupScheduler } from '../../../services/backup/backupScheduler.js';
import {
  loadBackupFolder, saveBackupFolder, folderPermission, writeBackup, downloadBackup,
  getIdleSeconds, setIdleSeconds as saveIdleSeconds, DEFAULT_IDLE_SECONDS,
} from '../../../services/backup/fileBackup.js';
import { backupCause, bannerDue, RETRY_MS, HIDE_MS } from '../../../services/backup/backupHealth.js';

export const MAX_WAIT_MS = 5 * 60 * 1000; // a busy base still backs up every 5 minutes

/**
 * A change to the race: any write to the race database except app settings and the
 * audit log (backup state changes are audited, and every audited action also writes
 * a real table). The backup's own database is a different database.
 */
const isRaceChange = (parts) => Object.keys(parts ?? {}).some(p => p.startsWith('idb://RaceTrackerDB/')
  && !p.startsWith('idb://RaceTrackerDB/settings/') && !p.startsWith('idb://RaceTrackerDB/audit_log/'));
const isCall = (parts) => Object.keys(parts ?? {}).some(p => p.startsWith('idb://RaceTrackerDB/radio_calls/'));

/** Audit only changes of state — working → failed → working — never each retry. */
const audit = (raceId, action, details) => db.audit_log.add({
  raceId, action, entityType: 'file_backup', entityId: raceId, changes: JSON.stringify(details ?? {}),
  performedBy: 'system', performedAt: TimeUtils.getCurrentTimestamp(),
}).catch(() => {});

/** One backup state for base: the header chip and the Receive banner read the same one. */
export const FileBackupContext = createContext(null);
export const useFileBackup = () => useContext(FileBackupContext);

/**
 * Base's second copy of the race: after `idleSeconds` with no new entries the whole
 * race is written to a file in the folder the operator chose.
 * status: 'off' (no folder) | 'ok' | 'pending' (changes not yet in the file)
 *   | 'paused' (Chrome needs an Allow tap) | 'error' (cause says why).
 * While paused or failing it retries every minute and on each new entry — checking
 * permission only: asking needs the Allow tap.
 */
export function useAutoFileBackup(raceIdIn) {
  const raceId = raceIdIn == null || raceIdIn === '' ? null : Number(raceIdIn); // old state may hold it as text
  const supported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  const [state, setState] = useState({
    status: 'off', cause: null, error: null, failures: 0, folderName: null, fileName: null,
    lastAt: null, lastKind: null, downloadedSinceFailure: false, hiddenUntil: null,
    changes: { calls: 0, other: 0 }, unsavedSince: null, idleSeconds: DEFAULT_IDLE_SECONDS,
  });
  const folderRef = useRef(null);
  const schedRef = useRef(null);
  const retryRef = useRef(null);
  const failingRef = useRef(false);
  const eventsRef = useRef([]); // changes not yet in a backup: { t, call }
  const patch = (p) => setState(s => ({ ...s, ...p }));

  const syncChanges = () => {
    const ev = eventsRef.current;
    const calls = ev.filter(e => e.call).length;
    patch({ changes: { calls, other: ev.length - calls }, unsavedSince: ev[0]?.t ?? null });
  };
  /** The first `n` changes are now in a backup. */
  const saved = (n) => { eventsRef.current.splice(0, n); syncChanges(); };

  const writeNow = () => { schedRef.current?.touch(); return schedRef.current?.flush(); };

  const armRetry = () => {
    if (retryRef.current) return;
    retryRef.current = setTimeout(() => { retryRef.current = null; writeNow(); }, RETRY_MS);
  };

  const failed = (status, cause, error) => {
    if (!failingRef.current) audit(raceId, 'backup-failed', { cause, error });
    failingRef.current = true;
    setState(s => ({ ...s, status, cause, error, failures: s.failures + 1 }));
    armRetry();
  };

  /** One attempt. Never asks for permission (that needs a tap) and never throws. */
  const write = useCallback(async () => {
    const folder = folderRef.current;
    if (!folder || raceId == null) return;
    const n = eventsRef.current.length;
    const permission = await folderPermission(folder);
    if (permission !== 'granted') {
      failed(permission === 'prompt' ? 'paused' : 'error', backupCause(null, permission), null);
      return;
    }
    try {
      const r = await writeBackup(folder, raceId);
      if (failingRef.current) audit(raceId, 'backup-recovered', {});
      failingRef.current = false;
      clearTimeout(retryRef.current); retryRef.current = null;
      saved(n);
      patch({ status: 'ok', cause: null, error: null, failures: 0, lastAt: r.at, lastKind: 'file', fileName: r.fileName, downloadedSinceFailure: false, hiddenUntil: null });
    } catch (e) {
      failed('error', backupCause(e), e?.message || String(e));
    }
  }, [raceId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!supported || raceId == null) return undefined;
    let live = true;
    const sched = createBackupScheduler({ idleMs: DEFAULT_IDLE_SECONDS * 1000, maxWaitMs: MAX_WAIT_MS, run: write });
    schedRef.current = sched;

    (async () => {
      const [folder, idleSeconds] = await Promise.all([loadBackupFolder(), getIdleSeconds()]);
      if (!live) return;
      sched.setIdleMs(idleSeconds * 1000);
      patch({ idleSeconds });
      if (!folder) return;
      folderRef.current = folder;
      patch({ folderName: folder.name ?? null });
      sched.touch(); sched.flush(); // a fresh copy on opening base, or 'paused' if Chrome needs a tap
    })();

    const onChange = (parts) => {
      if (!isRaceChange(parts) || !folderRef.current) return;
      eventsRef.current.push({ t: Date.now(), call: isCall(parts) });
      syncChanges();
      setState(s => (s.status === 'ok' ? { ...s, status: 'pending' } : s));
      sched.touch();
    };
    const onHide = () => { if (document.visibilityState === 'hidden') sched.flush(); };
    Dexie.on('storagemutated', onChange);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      live = false;
      Dexie.on.storagemutated.unsubscribe(onChange);
      document.removeEventListener('visibilitychange', onHide);
      clearTimeout(retryRef.current); retryRef.current = null;
      sched.flush(); // leaving base (or switching race): write what is still waiting
      sched.cancel();
    };
  }, [supported, raceId, write]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseFolder = useCallback(async () => {
    let folder;
    try {
      folder = await window.showDirectoryPicker({ id: 'racetracker-backup', mode: 'readwrite' });
    } catch (e) {
      if (e?.name === 'AbortError') return; // the picker was cancelled
      throw e;
    }
    await saveBackupFolder(folder);
    folderRef.current = folder;
    patch({ folderName: folder.name ?? null });
    await writeNow();
  }, []);

  /** The Allow tap: the one place that asks Chrome for permission. Writes straight away. */
  const resume = useCallback(async () => {
    const folder = folderRef.current;
    if (!folder) return;
    if (await folderPermission(folder, { request: true }) === 'granted') await writeNow();
  }, []);

  const backupNow = useCallback(() => writeNow(), []);

  /** Save a copy through the browser's downloads. Counts as a backup; the file is still broken. */
  const downloadNow = useCallback(async () => {
    if (raceId == null) return;
    const n = eventsRef.current.length;
    const r = await downloadBackup(raceId);
    saved(n);
    setState(s => ({ ...s, lastAt: r.at, lastKind: 'download', downloadedSinceFailure: failingRef.current || s.downloadedSinceFailure }));
  }, [raceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const hide = useCallback(() => patch({ hiddenUntil: Date.now() + HIDE_MS }), []);

  const setIdleSeconds = useCallback(async (n) => {
    await saveIdleSeconds(n);
    schedRef.current?.setIdleMs(n * 1000);
    patch({ idleSeconds: n });
  }, []);

  const failing = state.status === 'paused' || state.status === 'error';
  return {
    supported, ...state, failing,
    bannerDue: (now) => bannerDue({ ...state, failing }, now),
    chooseFolder, resume, backupNow, downloadNow, hide, setIdleSeconds,
  };
}
