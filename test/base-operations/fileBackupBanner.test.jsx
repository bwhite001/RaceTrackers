/**
 * The gold "File backup isn't working" banner on Receive: when it shows, what it
 * says for each cause, and that it never appears during a call or a correction.
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FileBackupContext } from '../../src/modules/base-operations/hooks/useAutoFileBackup.js';
import FileBackupBanner from '../../src/modules/base-operations/components/FileBackupBanner.jsx';
import FileBackupStatus from '../../src/modules/base-operations/components/FileBackupStatus.jsx';

const LAST = '2026-11-08T22:42:00.000Z';
const NOW = new Date('2026-11-08T23:05:00.000Z').getTime();

const backup = (over = {}) => ({
  supported: true, status: 'error', failing: true, cause: 'missing', error: 'gone', failures: 2,
  lastAt: LAST, lastKind: 'file', changes: { calls: 6, other: 3 }, folderName: 'Backups',
  bannerDue: () => true, resume: vi.fn(), chooseFolder: vi.fn(), backupNow: vi.fn(), downloadNow: vi.fn(), hide: vi.fn(),
  ...over,
});
const show = (b, props = {}) => render(
  <FileBackupContext.Provider value={b}><FileBackupBanner now={NOW} {...props} /></FileBackupContext.Provider>,
);

describe('file backup banner', () => {
  it('says when the last backup was and what has changed since', () => {
    show(backup());
    expect(screen.getByRole('status')).toHaveTextContent("File backup isn't working");
    expect(screen.getByText(/Last backup \d\d:\d\d · 23 min ago · 6 calls and 3 other changes since/)).toBeInTheDocument();
  });

  it('waits while a call or a correction is open', () => {
    const { container } = show(backup(), { inCall: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('not shown until it is due', () => {
    const { container } = show(backup({ bannerDue: () => false }));
    expect(container).toBeEmptyDOMElement();
  });

  it('permission lost: Allow', () => {
    const b = backup({ status: 'paused', cause: 'permission' });
    show(b);
    fireEvent.click(screen.getByRole('button', { name: 'Allow' }));
    expect(b.resume).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Download backup now' })).toBeInTheDocument();
  });

  it('folder missing or blocked: choose the folder again', () => {
    for (const cause of ['missing', 'blocked']) {
      const b = backup({ cause });
      const { unmount } = show(b);
      fireEvent.click(screen.getByRole('button', { name: 'Choose the folder again' }));
      expect(b.chooseFolder).toHaveBeenCalled();
      unmount();
    }
  });

  it('disk full: free some space, then Try again — no download, it needs the same disk', () => {
    const b = backup({ cause: 'full' });
    show(b);
    expect(screen.getByText('This device is out of space. Free some up, then try again.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(b.backupNow).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Download backup now' })).toBeNull();
  });

  it('download and hide', () => {
    const b = backup();
    show(b);
    fireEvent.click(screen.getByRole('button', { name: 'Download backup now' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide for 15 min' }));
    expect(b.downloadNow).toHaveBeenCalled();
    expect(b.hide).toHaveBeenCalled();
  });

  it('leaves out a count of nothing', () => {
    const { unmount } = show(backup({ changes: { calls: 1, other: 0 } }));
    expect(screen.getByText(/ago · 1 call since$/)).toBeInTheDocument();
    unmount();
    show(backup({ changes: { calls: 0, other: 0 } }));
    expect(screen.getByText(/ago · nothing new since$/)).toBeInTheDocument();
  });

  it('one change reads in the singular, no backup yet reads plainly', () => {
    show(backup({ lastAt: null, changes: { calls: 1, other: 1 } }));
    expect(screen.getByText(/No backup yet · 1 call and 1 other change since/)).toBeInTheDocument();
  });
});

describe('file backup chip', () => {
  it('stays gold after a download while the file is broken', () => {
    render(<FileBackupStatus backup={backup({ lastKind: 'download' })} />);
    const chip = screen.getByRole('button', { name: /^Last backup \d\d:\d\d \(downloaded\)$/ });
    expect(chip.className).toContain('bg-vk-gold');
  });

  it('a failure is gold, not red', () => {
    render(<FileBackupStatus backup={backup()} />);
    const chip = screen.getByRole('button', { name: 'Backup failed' });
    expect(chip.className).toContain('bg-vk-gold');
    expect(chip.className).not.toContain('bg-vk-red');
  });
});
