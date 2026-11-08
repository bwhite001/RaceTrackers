/**
 * Base backs the race up to a folder by itself: after N seconds with no new
 * entries, paused (never silently "ok") when the browser needs permission
 * again, and retried after a failed write.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, render } from '@testing-library/react';
import db from '../../src/shared/services/database/schema.js';
import { backupDb, saveBackupFolder } from '../../src/services/backup/fileBackup.js';
import { useAutoFileBackup } from '../../src/modules/base-operations/hooks/useAutoFileBackup.js';
import FileBackupStatus from '../../src/modules/base-operations/components/FileBackupStatus.jsx';
import { fakeFolder } from '../helpers/fakeFolder.js';

// fake-indexeddb can't store the fake folder's methods (a real FileSystemDirectoryHandle
// can): keep the chosen folder in memory here. Storing it is covered in fileBackup.test.js.
const saved = vi.hoisted(() => ({ folder: null }));
vi.mock('../../src/services/backup/fileBackup.js', async (importOriginal) => ({
  ...(await importOriginal()),
  saveBackupFolder: async (f) => { saved.folder = f; },
  loadBackupFolder: async () => saved.folder,
}));

const raceId = 803;
const FILE = 'race-backup-Backup-Race-2026-11-08-race803.json';
const fileData = (folder) => JSON.parse(folder.files[FILE]).data;
const tick = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
// waitFor polls with setTimeout, which is faked here; IndexedDB (fake-indexeddb) runs on setImmediate
const waitFor = async (check) => {
  for (let i = 0; ; i++) {
    try { return check(); } catch (e) { if (i > 500) throw e; }
    await act(() => new Promise(r => setImmediate(r)));
  }
};

describe('automatic file backup', () => {
  let folder;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    await Promise.all(['races', 'radio_calls', 'settings', 'audit_log', 'withdrawal_records'].map(t => db[t].clear()));
    await backupDb.kv.clear();
    saved.folder = null;
    await db.races.put({ id: raceId, name: 'Backup Race', date: '2026-11-08', startTime: '06:30', minRunner: 1, maxRunner: 20 });
    folder = fakeFolder();
    window.showDirectoryPicker = vi.fn().mockResolvedValue(folder);
  });
  afterEach(() => { vi.useRealTimers(); delete window.showDirectoryPicker; });

  it('a base entry is in the file 30 s later', async () => {
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    expect(result.current.status).toBe('ok');
    expect(fileData(folder).radioCalls).toHaveLength(0);

    await act(() => db.radio_calls.add({ raceId, checkpointNumber: 1, receivedAt: '2026-11-07T21:30:00.000Z', undoneAt: null }));
    await waitFor(() => expect(result.current.status).toBe('pending'));
    await tick(29000);
    expect(fileData(folder).radioCalls).toHaveLength(0);
    await tick(1000);
    await waitFor(() => expect(fileData(folder).radioCalls).toHaveLength(1));
    expect(result.current.status).toBe('ok');
    expect(result.current.lastAt).toMatch(/^\d{4}-/);
  });

  it('settings writes alone do not trigger a backup', async () => {
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    expect(folder.writes).toBe(1);
    await act(() => db.settings.put({ key: 'x', value: 1 }));
    await tick(60000);
    expect(folder.writes).toBe(1);
    expect(result.current.status).toBe('ok');
  });

  it('paused after reload until tapped', async () => {
    folder.permission = 'prompt';
    await saveBackupFolder(folder);
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await waitFor(() => expect(result.current.status).toBe('paused'));
    expect(folder.files[FILE]).toBeUndefined();
    await act(() => result.current.resume());
    expect(result.current.status).toBe('ok');
    expect(fileData(folder).races[0].id).toBe(raceId);
  });

  it('failed write reports and retries', async () => {
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    folder.fail = new DOMException('The folder is gone', 'NotFoundError');
    await act(() => result.current.chooseFolder());
    expect(result.current.status).toBe('error');
    expect(result.current.error).toMatch(/gone/);
    await act(() => db.radio_calls.add({ raceId, checkpointNumber: 2, receivedAt: '2026-11-07T21:40:00.000Z', undoneAt: null }));
    await tick(30000);
    await waitFor(() => expect(result.current.status).toBe('ok'));
    expect(fileData(folder).radioCalls).toHaveLength(1);
  });

  it('the idle delay can be changed and is remembered', async () => {
    const { result, unmount } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await act(() => result.current.setIdleSeconds(10));
    await act(() => db.radio_calls.add({ raceId, checkpointNumber: 1, receivedAt: '2026-11-07T21:30:00.000Z', undoneAt: null }));
    await tick(10000);
    await waitFor(() => expect(fileData(folder).radioCalls).toHaveLength(1));
    unmount();
    const again = renderHook(() => useAutoFileBackup(raceId));
    await waitFor(() => expect(again.result.current.idleSeconds).toBe(10));
  });

  it('leaving base writes what is still waiting', async () => {
    const { result, unmount } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await act(() => db.radio_calls.add({ raceId, checkpointNumber: 1, receivedAt: '2026-11-07T21:30:00.000Z', undoneAt: null }));
    await waitFor(() => expect(result.current.status).toBe('pending'));
    unmount();
    await waitFor(() => expect(fileData(folder).radioCalls).toHaveLength(1));
  });

  it('Back up now waits for a write already going — never two at once', async () => {
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await act(() => db.radio_calls.add({ raceId, checkpointNumber: 1, receivedAt: '2026-11-07T21:30:00.000Z', undoneAt: null }));
    folder.delay = 50;
    await tick(30000); // the scheduled write starts and is slow
    await act(() => result.current.backupNow());
    await waitFor(() => expect(folder.open).toBe(0));
    expect(folder.maxOpen).toBe(1);
    expect(fileData(folder).radioCalls).toHaveLength(1);
  });

  const addCall = (cp = 1) => act(() => db.radio_calls.add({ raceId, checkpointNumber: cp, receivedAt: '2026-11-07T21:30:00.000Z', undoneAt: null }));
  const gone = () => new DOMException('The folder is gone', 'NotFoundError');

  it('the minute retry only checks permission — it never asks', async () => {
    folder.permission = 'prompt';
    await saveBackupFolder(folder);
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await waitFor(() => expect(result.current.status).toBe('paused'));
    await addCall();
    await tick(3 * 60000);
    expect(folder.requests).toBe(0);
    expect(result.current.status).toBe('paused');
    expect(result.current.cause).toBe('permission');
    await act(() => result.current.resume()); // the Allow tap
    expect(folder.requests).toBe(1);
    expect(result.current.status).toBe('ok');
  });

  it('the banner comes about a minute after the first failure (the second try)', async () => {
    folder.failAlways = gone();
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    expect(result.current.failures).toBe(1);
    expect(result.current.cause).toBe('missing');
    expect(result.current.bannerDue(Date.now())).toBe(false);
    await tick(59000);
    expect(result.current.bannerDue(Date.now())).toBe(false);
    await tick(1000);
    await waitFor(() => expect(result.current.failures).toBe(2));
    expect(result.current.bannerDue(Date.now())).toBe(true);
  });

  it('counts calls and other changes not yet in the file', async () => {
    folder.failAlways = gone();
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await addCall();
    await act(() => db.withdrawal_records.add({ raceId, runnerNumber: 5, checkpoint: 1, withdrawalTime: '2026-11-07T21:35:00.000Z', reversedAt: null }));
    await waitFor(() => expect(result.current.changes).toEqual({ calls: 1, other: 1 }));
    expect(result.current.unsavedSince).toBeGreaterThan(0);
    folder.failAlways = null;
    await act(() => result.current.backupNow());
    expect(result.current.changes).toEqual({ calls: 0, other: 0 });
    expect(result.current.unsavedSince).toBeNull();
  });

  it('a download counts as a backup, but the chip stays gold while the file is broken', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    folder.failAlways = gone();
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await addCall();
    await tick(60000);
    await waitFor(() => expect(result.current.bannerDue(Date.now())).toBe(true));
    await act(() => result.current.downloadNow());
    expect(result.current.lastKind).toBe('download');
    expect(result.current.failing).toBe(true);
    expect(result.current.changes).toEqual({ calls: 0, other: 0 });
    expect(result.current.bannerDue(Date.now())).toBe(false);
    await tick(2 * 60000); // retries keep failing: no banner while nothing new is at risk
    expect(result.current.bannerDue(Date.now())).toBe(false);
    await addCall(2);
    await tick(5 * 60000 + 1000);
    expect(result.current.bannerDue(Date.now())).toBe(true);
  });

  it('the audit log records only failing and working again', async () => {
    folder.failAlways = gone();
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await tick(3 * 60000);
    folder.failAlways = null;
    await tick(60000);
    await waitFor(() => expect(result.current.status).toBe('ok'));
    const log = await db.audit_log.where('raceId').equals(raceId).toArray();
    expect(log.map(r => r.action)).toEqual(['backup-failed', 'backup-recovered']);
    expect(log.every(r => r.entityType === 'file_backup')).toBe(true);
  });

  it('hide for 15 minutes, then the banner is back; the chip stays gold', async () => {
    folder.failAlways = gone();
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    await tick(60000);
    await waitFor(() => expect(result.current.bannerDue(Date.now())).toBe(true));
    act(() => result.current.hide());
    expect(result.current.bannerDue(Date.now())).toBe(false);
    expect(result.current.failing).toBe(true);
    await tick(15 * 60000);
    expect(result.current.bannerDue(Date.now())).toBe(true);
  });

  it('a race number stored as text still backs up', async () => {
    const { result } = renderHook(() => useAutoFileBackup(String(raceId)));
    await act(() => result.current.chooseFolder());
    expect(result.current.status).toBe('ok');
    expect(fileData(folder).races[0].id).toBe(raceId);
  });

  it('cancelling the folder picker is quiet', async () => {
    window.showDirectoryPicker = vi.fn().mockRejectedValue(new DOMException('The user aborted a request.', 'AbortError'));
    const { result } = renderHook(() => useAutoFileBackup(raceId));
    await act(() => result.current.chooseFolder());
    expect(result.current.status).toBe('off');
    expect(result.current.error).toBeNull();
  });

  it('hidden when the browser has no folder access', () => {
    delete window.showDirectoryPicker;
    const { container } = render(<FileBackupStatus backup={{ supported: false }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
