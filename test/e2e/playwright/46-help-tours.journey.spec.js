/**
 * Guided tours (driver.js). No tour starts on its own; every screen's tour
 * opens from Help / Tour. The base station keyboard
 * layer is paused while a tour is open.
 */
import { test, expect } from './fixtures.js';
import { seedRace } from '../../../scripts/ui-validation/seed.mjs';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
const popover = (page) => page.locator('.driver-popover');
const title = (page) => page.locator('.driver-popover-title');
/** Title shown and the fade-in finished, so the step's screenshot isn't half-transparent */
const showing = async (page, t) => {
  await expect(title(page)).toHaveText(t, { timeout: 15000 });
  await expect(popover(page)).toHaveCSS('opacity', '1');
};

test.describe('Guided Tours', () => {
  test('home tour stays closed on first visit and opens from Help', async ({ page, step }) => {
    // The fixture marks the home tour seen; clear it so this is a true first visit.
    await page.addInitScript(() => localStorage.removeItem('rt-tour-seen:home'));

    await step('First visit — no tour, Help button in the header', async () => {
      await page.goto(`${BASE}/`);
      await expect(page.getByRole('button', { name: 'Help' })).toBeVisible();
      await page.waitForTimeout(500);
      await expect(popover(page)).toBeHidden();
    });

    await step('Help → Take the tour', async () => {
      await page.getByRole('button', { name: 'Help' }).click();
      await page.getByRole('button', { name: /take the tour/i }).click();
      await showing(page, 'Checkpoint');
    });

    await step('Next through to Help and tours', async () => {
      for (const t of ['Base station', 'Race setup', 'Help and tours']) {
        await popover(page).getByRole('button', { name: /next/i }).click();
        await showing(page, t);
      }
      // A tap on the highlighted element (Help) doesn't act mid-tour
      const box = await page.getByRole('button', { name: 'Help' }).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.getByText('Race Tracker Pro — Help')).toBeHidden();
      await showing(page, 'Help and tours');
      await popover(page).getByRole('button', { name: /done/i }).click();
      await expect(popover(page)).toBeHidden();
    });
  });

  test('checkpoint operator replays the checkpoint tour', async ({ page, step }) => {
    await seedRace(page, BASE);
    await page.goto(`${BASE}/checkpoint/1`);

    await step('Tour button starts the checkpoint tour', async () => {
      await page.getByRole('button', { name: 'Tour' }).click({ timeout: 15000 });
      await showing(page, 'Your numbers');
    });

    await step('Step through to Mark runners', async () => {
      await popover(page).getByRole('button', { name: /next/i }).click();
      await showing(page, 'Your role');
      await popover(page).getByRole('button', { name: /next/i }).click();
      await showing(page, 'Mark runners');
    });

    await step('Dark mode — tour popover stays readable', async () => {
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      const bg = await popover(page).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(bg).not.toBe('rgb(255, 255, 255)');
      await page.keyboard.press('Escape');
      await expect(popover(page)).toBeHidden();
    });
  });

  test('base station tour pauses the keyboard', async ({ page, step }) => {
    await page.setViewportSize({ width: 1112, height: 834 });
    await seedRace(page, BASE);
    await page.goto(`${BASE}/base-station/operations`);
    await expect(page.getByRole('heading', { name: /who's calling/i })).toBeVisible({ timeout: 15000 });

    await step('Help → Take the tour', async () => {
      await page.getByRole('button', { name: 'Help' }).click();
      await page.getByRole('button', { name: /take the tour/i }).click();
      await showing(page, 'Tabs');
    });

    await step('Keys do not reach base while touring', async () => {
      await page.keyboard.press('?');
      await page.keyboard.type('1');
      await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeHidden();
      await expect(page.locator('#rx-cp')).toHaveValue('');
    });

    await step('Escape ends the tour and keys work again', async () => {
      await page.keyboard.press('Escape');
      await expect(popover(page)).toBeHidden();
      await page.keyboard.press('?');
      await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
    });
  });
});
