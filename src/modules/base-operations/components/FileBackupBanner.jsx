import React from 'react';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { Button } from '../../../design-system/components';
import TimeUtils from '../../../services/timeUtils.js';
import { hhmm } from '../../../services/blocks.js';
import { useFileBackup } from '../hooks/useAutoFileBackup.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** What went wrong, in plain words, and the one button that fixes it. */
const CAUSE = {
  permission: { text: 'Chrome needs your OK to keep saving to the backup folder.', fix: 'Allow', act: b => b.resume() },
  blocked: { text: 'Access to the backup folder was blocked.', fix: 'Choose the folder again', act: b => b.chooseFolder() },
  missing: { text: "The backup folder can't be found — it may have been moved or deleted.", fix: 'Choose the folder again', act: b => b.chooseFolder() },
  full: { text: 'This device is out of space. Free some up, then try again.', fix: 'Try again', act: b => b.backupNow(), noDownload: true },
  other: { text: "The backup file couldn't be saved.", fix: 'Try again', act: b => b.backupNow() },
};

/**
 * Gold banner at the top of Receive when the file backup has stopped. A failed
 * backup loses no race data — it is all still in the browser — so it never
 * interrupts: it waits while a call or a correction is open (`inCall`).
 */
const FileBackupBanner = ({ inCall = false, now = Date.now() }) => {
  const b = useFileBackup();
  if (!b?.supported || inCall || !b.bannerDue(now)) return null;
  const c = CAUSE[b.cause] ?? CAUSE.other;
  const counts = [
    b.changes.calls && plural(b.changes.calls, 'call', 'calls'),
    b.changes.other && plural(b.changes.other, 'other change', 'other changes'),
  ].filter(Boolean);
  const since = counts.length ? `${counts.join(' and ')} since` : 'nothing new since';
  const last = b.lastAt
    ? `Last backup ${hhmm(b.lastAt)}${b.lastKind === 'download' ? ' (downloaded)' : ''} · ${Math.max(0, TimeUtils.minutesBetween(b.lastAt, new Date(now).toISOString()))} min ago`
    : 'No backup yet';

  return (
    <section role="status" aria-labelledby="fbk-hd" data-testid="file-backup-banner"
      className="bg-vk-gold-tint border-2 border-vk-gold rounded-card px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <ExclamationTriangleIcon className="w-6 h-6 text-vk-ink shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-[240px] flex flex-col gap-0.5">
        <h2 id="fbk-hd" className="font-display font-bold text-[15px] text-vk-ink">File backup isn't working</h2>
        <p className="text-sm">{c.text}{b.cause === 'other' && b.error ? ` (${b.error})` : ''}</p>
        <p className="text-xs text-vk-muted">{last} · {since}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="gold" size="primary" className="!text-[13px]" onClick={() => c.act(b)}>{c.fix}</Button>
        {!c.noDownload && <Button variant="blueOutline" size="primary" className="!text-[13px]" onClick={b.downloadNow}>Download backup now</Button>}
        <Button variant="ghost" onClick={b.hide}>Hide for 15 min</Button>
      </div>
    </section>
  );
};

export default FileBackupBanner;
