/**
 * Smoke Test — Full Race Workflow (Hinterland Ultra 2026)
 *
 * Comprehensive regression spec covering all three operator roles and asserting
 * specifically on the 62-issue fix areas, so regressions are caught automatically.
 *
 * Scenario: 21 runners (100–120), 3 named checkpoints
 *   - Ridgeline   (CP1)
 *   - Valley Crossing (CP2)
 *   - Summit      (CP3)
 *
 * Phases (every phase asserts; none soft-skips — a skip here hid #16 and #18):
 *   Phase 1 — Race Overview (compact ranges, CP names, CP button → checkpoint)
 *   Phase 2 — Checkpoint header & grid (name in header, runner cells)
 *   Phase 3 — Grid-tap → Callout sheet (marked runners appear in the next call)
 *   Phase 4 — Callout sheet "Base copied — mark sent" is a real button
 *   Phase 5 — Checkpoint Overview tab (actual pass counts, not 0)
 *   Phase 6 — Base Station receives a Finish call (stats refresh)
 *   Phase 7 — Current leaders (formatted time, Finish as last seen)
 *   Phase 8 — Reports → Exports (3-checkpoint dropdown, CSV extension)
 *   Phase 9 — Home race card (21 runners, 6 completed — #18 write-through)
 *
 * The race is dated today so the Home card shows its progress counters, and
 * a second (past) race is added because Home lists race cards only when the
 * device has more than one race.
 *
 * Issues covered: #12, #16, #18, #23, #25–#27, #30, #39, #51–#54, #56–#59
 *
 * Run: make test-e2e  or  npx playwright test test/e2e/playwright/15-smoke-test.journey.spec.js
 */

import { test, expect } from '@playwright/test';
import { seedRace, skipHomeTour } from './helpers.js';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';

// Local yyyy-MM-dd — Home only shows progress counters for a race dated today
const today = (() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();

const RACE = {
  name: 'Hinterland Ultra 2026',
  date: today,
  startTime: '07:00',
  runnerRange: { min: 100, max: 120 }, // 21 runners
  checkpoints: [
    { number: 1, name: 'Ridgeline' },
    { number: 2, name: 'Valley Crossing' },
    { number: 3, name: 'Summit' },
  ],
};
const TOTAL = 21;

// Runners marked via grid tap at CP1 (to test callout appearance)
const GRID_RUNNERS = [100, 101];
// Runners base receives in one Finish call
const BATCH_RUNNERS = [103, 104, 105, 106];

let _ctx = null;
let _page = null;
let _raceId = null;

/** Home lists race cards only with 2+ races on the device: add an older one. */
const addPastRace = (page) => page.evaluate(() => new Promise((res, rej) => {
  const req = indexedDB.open('RaceTrackerDB');
  req.onerror = () => rej(req.error);
  req.onsuccess = () => {
    const tx = req.result.transaction('races', 'readwrite');
    tx.objectStore('races').add({ name: 'Last Year Ultra', date: '2025-03-15', startTime: '07:00', minRunner: 1, maxRunner: 5, createdAt: new Date().toISOString() });
    tx.oncomplete = res;
    tx.onerror = () => rej(tx.error);
  };
}));

// ─────────────────────────────────────────────
// Shared browser context — all phases serial
// ─────────────────────────────────────────────
test.describe('Smoke Test — Hinterland Ultra 2026', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async ({ browser }) => {
    _ctx = await browser.newContext();
    await skipHomeTour(_ctx);
    _page = await _ctx.newPage();
    _page.on('dialog', async d => { await d.dismiss(); });

    // Patch SW reload
    await _page.addInitScript(() => {
      try {
        Object.defineProperty(Location.prototype, 'reload', { value: () => {}, configurable: true, writable: true });
      } catch (_) { /* ignore */ }
    });

    // Seed the race (fast ~200 ms)
    _raceId = await seedRace(_page, {
      name: RACE.name,
      date: RACE.date,
      startTime: RACE.startTime,
      runnerRange: RACE.runnerRange,
      checkpoints: RACE.checkpoints,
    });
    await addPastRace(_page);
  });

  test.afterAll(async () => {
    await _ctx?.close();
    _ctx = null;
    _page = null;
  });

  // ─────────────────────────────────────────────
  // PHASE 1 — RACE OVERVIEW
  // ─────────────────────────────────────────────
  test('Phase 1 — Race Overview: compact ranges, checkpoint names, navigation', async () => {
    await test.step('Race overview loaded', async () => {
      await _page.goto(`${BASE}/race-maintenance/overview?raceId=${_raceId}`);
      await expect(_page.getByText(RACE.name)).toBeVisible({ timeout: 10000 });
    });

    await test.step('#12 — Compact runner count (not 21 individual numbers)', async () => {
      await expect(_page.getByText(`${TOTAL} runners`, { exact: true })).toBeVisible();
      const allRunnerBadges = _page.locator('span').filter({ hasText: /^1\d\d$/ });
      expect(await allRunnerBadges.count()).toBeLessThan(TOTAL);
    });

    await test.step('#23 — Checkpoint names shown in overview (not just "Checkpoint N")', async () => {
      for (const cp of RACE.checkpoints) {
        await expect(_page.getByRole('button', { name: cp.name, exact: true })).toBeVisible({ timeout: 5000 });
      }
    });

    await test.step('#16 — A checkpoint button opens that checkpoint (not home)', async () => {
      await _page.getByRole('button', { name: 'Ridgeline', exact: true }).click();
      await _page.waitForURL(/\/checkpoint\/1$/, { timeout: 10000 });
      await expect(_page.getByRole('heading', { name: 'Checkpoint 1' })).toBeVisible();
      // and it stays there (the bug redirected to /checkpoint, then home)
      await _page.waitForTimeout(1000);
      expect(new URL(_page.url()).pathname).toBe('/checkpoint/1');
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 2 — CHECKPOINT HEADER & GRID
  // ─────────────────────────────────────────────
  test('Phase 2 — Checkpoint: header shows name, grid cells visible', async () => {
    await test.step('Navigate to Checkpoint 1', async () => {
      await _page.goto(`${BASE}/checkpoint/1`);
      await expect(_page.getByRole('heading', { name: 'Checkpoint 1' })).toBeVisible({ timeout: 15000 });
    });

    await test.step('#23 — Checkpoint header shows "Ridgeline"', async () => {
      await expect(_page.getByText('Ridgeline')).toBeVisible();
    });

    await test.step('Grid cells are visible', async () => {
      await expect(_page.getByRole('button', { name: 'Runner 100, to come' })).toBeVisible();
      await expect(_page.getByRole('button', { name: /^Runner 1\d\d, to come$/ })).toHaveCount(20); // first group, 100–119
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 3 — GRID-TAP → CALLOUT SHEET
  // ─────────────────────────────────────────────
  test('Phase 3 — Grid-click marks runners; they appear in Callout Sheet', async () => {
    await test.step('Tap runners 100 and 101 as they pass', async () => {
      for (const n of GRID_RUNNERS) {
        await _page.getByRole('button', { name: `Runner ${n}, to come` }).click();
        await expect(_page.getByRole('button', { name: new RegExp(`^Runner ${n}, \\d\\d:\\d\\d$`) })).toBeVisible();
      }
    });

    await test.step('#26 — Grid-tapped runners appear in the next call', async () => {
      await _page.getByRole('navigation', { name: 'Checkpoint tabs' }).getByRole('button', { name: /^Callout/ }).click();
      const nextCall = _page.getByRole('region', { name: /^Next call/ });
      await expect(nextCall).toBeVisible({ timeout: 5000 });
      await expect(nextCall).toContainText('2 competitors');
      for (const n of GRID_RUNNERS) await expect(nextCall).toContainText(String(n));
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 4 — CALLOUT SHEET UX
  // ─────────────────────────────────────────────
  test('Phase 4 — Callout Sheet: Mark Called is a styled button', async () => {
    await test.step('#25 — "Base copied — mark sent" is a real <button>', async () => {
      const btn = _page.getByRole('region', { name: /^Next call/ }).getByRole('button', { name: /base copied — mark sent/i });
      await expect(btn).toBeVisible();
      expect(await btn.evaluate(el => el.tagName)).toBe('BUTTON');
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 5 — CHECKPOINT OVERVIEW TAB
  // ─────────────────────────────────────────────
  test('Phase 5 — Checkpoint Overview: shows actual pass counts (not 0)', async () => {
    await test.step('Navigate to Overview tab', async () => {
      await _page.getByRole('navigation', { name: 'Checkpoint tabs' }).getByRole('button', { name: 'Overview' }).click();
      await expect(_page.getByRole('heading', { name: /Overview/ })).toBeVisible();
    });

    await test.step('#30 — Overview shows the 2 passed runners', async () => {
      await expect(_page.getByText(`2 of ${TOTAL} through`)).toBeVisible();
      await expect(_page.getByRole('img', { name: /2 passed not called in, 19 to come/ })).toBeVisible();
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 6 — BASE STATION ENTRY
  // ─────────────────────────────────────────────
  test('Phase 6 — Base Station: batch submit updates stats', async () => {
    await test.step('Navigate to Base Station', async () => {
      await _page.goto(`${BASE}/base-station/operations`);
      await expect(_page.getByRole('heading', { name: /who's calling/i })).toBeVisible({ timeout: 15000 });
    });

    await test.step('Finish calls in runners 103–106', async () => {
      await _page.getByRole('button', { name: /^Finish,/ }).click();
      for (const num of BATCH_RUNNERS) {
        await _page.fill('#bib-heard', String(num));
        await _page.keyboard.press('Enter');
      }
      await _page.getByRole('button', { name: `Complete · ${BATCH_RUNNERS.length}` }).click();
      await expect(_page.getByText(`${BATCH_RUNNERS.length} recorded at Finish`)).toBeVisible();
      await _page.getByRole('button', { name: 'Next call' }).click();
      await expect(_page.getByTestId('board-count-Finish')).toHaveText(String(BATCH_RUNNERS.length));
    });

    await test.step('#39/#59 — Overview stats show 4 finished', async () => {
      await _page.getByRole('tab', { name: 'Overview' }).click();
      await expect(_page.getByText(/Finished\s*4\b/)).toBeVisible({ timeout: 5000 });
      await expect(_page.getByRole('img', { name: `Finish: 4 of ${TOTAL}` })).toBeVisible();
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 7 — BASE STATION LEADERBOARD
  // ─────────────────────────────────────────────
  test('Phase 7 — Leaderboard: formatted time, batch runners as Finished', async () => {
    const leaders = () => _page.getByRole('region', { name: 'Current leaders' });

    await test.step('Current leaders table is on the Overview tab', async () => {
      await expect(leaders().getByRole('table')).toBeVisible();
    });

    await test.step('#56 — Time column shows HH:MM, not an ISO string', async () => {
      const row103 = leaders().getByRole('row').filter({ has: _page.getByRole('cell', { name: '103', exact: true }) });
      await expect(row103.getByRole('cell').nth(4)).toHaveText(/^\d\d:\d\d$/);
      await expect(leaders().getByText(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/)).toHaveCount(0);
    });

    await test.step('#58 — Finish-call runners are last seen at the Finish', async () => {
      for (const n of BATCH_RUNNERS) {
        const row = leaders().getByRole('row').filter({ has: _page.getByRole('cell', { name: String(n), exact: true }) });
        await expect(row.getByRole('cell').last()).toHaveText('Finish');
      }
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 8 — REPORTS
  // ─────────────────────────────────────────────
  test('Phase 8 — Reports: correct CP dropdown, CSV download extension', async () => {
    await test.step('Reports → Exports → Missing Numbers Report', async () => {
      await _page.getByRole('tab', { name: 'Reports' }).click();
      await _page.getByRole('navigation', { name: 'Reports' }).getByRole('button', { name: /^Exports/ }).click();
      await _page.getByRole('button', { name: /^Missing Numbers Report/ }).click();
    });

    await test.step('#54 — Checkpoint dropdown lists this race\'s 3 checkpoints', async () => {
      const cpSelect = _page.getByRole('combobox', { name: 'Checkpoint' });
      await expect(cpSelect).toBeVisible();
      await expect(cpSelect.locator('option')).toHaveText(RACE.checkpoints.map(cp => cp.name));
    });

    await test.step('#53 — CSV format downloads as .csv', async () => {
      await _page.getByRole('button', { name: /^CSV Comma-separated/ }).click();
      const downloadPromise = _page.waitForEvent('download', { timeout: 10000 });
      await _page.getByRole('button', { name: 'Generate Report' }).click();
      const download = await downloadPromise;
      expect(download.suggestedFilename()).toMatch(/\.csv$/i);
    });
  });

  // ─────────────────────────────────────────────
  // PHASE 9 — HOME CARD
  // ─────────────────────────────────────────────
  test('Phase 9 — Home card: shows correct runner counts (not all zeros)', async () => {
    const card = () => _page.getByRole('region', { name: /races on this device/i })
      .locator('div').filter({ has: _page.getByText(RACE.name, { exact: true }) })
      .filter({ hasText: 'Total Runners' }).last();

    await test.step('Navigate to homepage', async () => {
      await _page.goto(`${BASE}/`);
      await expect(_page.getByRole('heading', { name: /races on this device/i })).toBeVisible({ timeout: 10000 });
    });

    await test.step('#18 — Race card shows total runners (21, not 0)', async () => {
      // The value sits next to its own label — not anywhere on the page (the
      // old /21.*runner/ regex matched the footer's "Version 3.21.0")
      const total = card().getByText('Total Runners', { exact: true }).locator('xpath=following-sibling::*[1]');
      await expect(total).toHaveText(String(TOTAL));
    });

    await test.step('#18 — Progress counts the 6 runners marked at CP1 and the Finish', async () => {
      const done = GRID_RUNNERS.length + BATCH_RUNNERS.length;
      await expect(card().getByText(`${done} completed`, { exact: true })).toBeVisible();
      await expect(card().getByText(`${TOTAL - done} not started`, { exact: true })).toBeVisible();
      await expect(card().getByText(`${Math.round((done / TOTAL) * 100)}%`, { exact: true })).toBeVisible();
    });
  });
});
