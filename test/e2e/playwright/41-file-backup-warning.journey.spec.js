/**
 * The file backup stops working mid-race: the chip goes gold at once, a gold
 * banner follows on the second failed try (never during a call or a
 * correction), a download stands in as a backup, and choosing the folder
 * again puts it right. No race data is lost at any point.
 *
 * The folder picker is stood in by folders in the browser's private file
 * system (OPFS); deleting one gives the real "folder not found" failure.
 */
import { test, expect } from './fixtures.js';
import { seedRace } from '../../../scripts/ui-validation/seed.mjs';

const BASE = 'http://localhost:3000';

test.describe('File backup warning', () => {
  test('base sees the backup has stopped, keeps working, and fixes it', async ({ page, step }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 1280, height: 900 });
    // Each pick hands out a new folder: backups-1, backups-2, …
    await page.addInitScript(() => {
      window.showDirectoryPicker = async () => {
        const n = Number(sessionStorage.getItem('picks') || 0) + 1;
        sessionStorage.setItem('picks', String(n));
        return (await navigator.storage.getDirectory()).getDirectoryHandle(`backups-${n}`, { create: true });
      };
    });
    await page.clock.install();
    await seedRace(page, BASE);
    await page.goto(`${BASE}/base-station/operations`);
    await expect(page.getByRole('heading', { name: /who's calling/i })).toBeVisible({ timeout: 15000 });
    const banner = page.getByRole('status').filter({ hasText: "File backup isn't working" });

    await step('Backups going to a folder — the chip says Backed up', async () => {
      await page.getByRole('button', { name: 'File backup off' }).click();
      const sheet = page.getByRole('dialog', { name: 'File backup' });
      await sheet.getByRole('button', { name: 'Choose folder…' }).click();
      await sheet.getByRole('button', { name: 'Close' }).click();
      await expect(page.getByRole('button', { name: /^Backed up \d\d:\d\d$/ })).toBeVisible();
    });

    await step('The folder is deleted, CP1 calls in — the chip goes gold, no banner yet', async () => {
      await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('backups-1', { recursive: true }));
      await page.getByRole('button', { name: /^CP1,/ }).click();
      await page.fill('#bib-heard', '100');
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: /^Complete/ }).click();
      await page.getByRole('button', { name: 'Next call' }).click();
      await page.clock.fastForward(31000);
      await expect(page.getByRole('button', { name: 'Backup failed' })).toBeVisible();
      await expect(banner).toHaveCount(0);
    });

    await step('A minute later the second try fails — the gold banner says why and how to fix it', async () => {
      await page.clock.fastForward(61000);
      await expect(banner).toBeVisible();
      await expect(banner).toContainText("can't be found");
      await expect(banner).toContainText(/Last backup \d\d:\d\d · \d+ min ago · 1 call/);
      await expect(banner.getByRole('button', { name: 'Choose the folder again' })).toBeVisible();
      await expect(banner.getByRole('button', { name: 'Download backup now' })).toBeVisible();
    });

    await step('During a call or a correction the banner waits', async () => {
      await page.getByRole('button', { name: /^CP2,/ }).click();
      await expect(banner).toHaveCount(0);
      await page.getByRole('button', { name: 'Correction', exact: true }).click();
      await expect(banner).toHaveCount(0);
      await page.getByRole('button', { name: /^Back to call/ }).click();
      await page.getByRole('button', { name: 'Cancel call' }).click();
      await expect(banner).toBeVisible();
    });

    await step('Download backup now — counts as a backup; the chip stays gold', async () => {
      const [dl] = await Promise.all([page.waitForEvent('download'), banner.getByRole('button', { name: 'Download backup now' }).click()]);
      expect(dl.suggestedFilename()).toMatch(/^race-backup-.*-race\d+\.json$/);
      await expect(page.getByRole('button', { name: /^Last backup \d\d:\d\d \(downloaded\)$/ })).toBeVisible();
      await expect(banner).toHaveCount(0);
    });

    await step('Choose the folder again — the backup is working and the chip clears', async () => {
      await page.getByRole('button', { name: /^Last backup/ }).click();
      const sheet = page.getByRole('dialog', { name: 'File backup' });
      await sheet.getByRole('button', { name: 'Change folder…' }).click();
      await sheet.getByRole('button', { name: 'Close' }).click();
      await expect(page.getByRole('button', { name: /^Backed up \d\d:\d\d$/ })).toBeVisible();
      const saved = await page.evaluate(async () => {
        const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('backups-2');
        for await (const [, h] of dir.entries()) return JSON.parse(await (await h.getFile()).text()).data.radioCalls.length;
        return 0;
      });
      expect(saved).toBe(1);
    });
  });
});
