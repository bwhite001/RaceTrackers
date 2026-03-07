#!/usr/bin/env node
/**
 * sync-templates.js
 *
 * Dual-mode script for updating race templates from TRAQ.
 *
 * Local:  npm run sync-templates          (interactive, with prompts)
 * CI:     npm run sync-templates -- --ci  (non-interactive, auto-applies)
 * Flags:  --dry-run  skip write/commit
 *         --mock-traq  use mock HTML fixtures from scripts/mock-traq-responses/
 *         --ci  non-interactive mode for GitHub Actions
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import prompts from 'prompts';
import * as cheerio from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// ─── CLI flags ────────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const MOCK_TRAQ = args.includes('--mock-traq');
const CI = args.includes('--ci');

// ─── Helpers ──────────────────────────────────────────────────────────────────

function header(step, total, label) {
  console.log('\n' + chalk.bold.cyan(`[${step}/${total}] ${label}`));
}

function ok(msg)   { console.log(chalk.green('  ✓ ') + msg); }
function warn(msg) { console.log(chalk.yellow('  ⚠ ') + msg); }
function fail(msg) { console.log(chalk.red('  ✗ ') + msg); }
function info(msg) { console.log(chalk.gray('  · ') + msg); }

// ─── Step 1: Load existing templates ─────────────────────────────────────────

async function loadConfig() {
  const configPath = path.join(__dirname, 'sync-config.json');
  const raw = await fs.readFile(configPath, 'utf-8');
  return JSON.parse(raw);
}

async function loadTemplate(templateFile) {
  const fullPath = path.join(ROOT, templateFile);
  const raw = await fs.readFile(fullPath, 'utf-8');
  return JSON.parse(raw);
}

// ─── Step 2: Fetch TRAQ data ──────────────────────────────────────────────────

async function fetchTRAQData(race) {
  const url = race.traqUrl;

  if (MOCK_TRAQ) {
    const fixturePath = path.join(__dirname, 'mock-traq-responses', `${race.id}.html`);
    try {
      const html = await fs.readFile(fixturePath, 'utf-8');
      return parseTRAQHtml(html, race.selectors);
    } catch {
      warn(`No mock fixture for ${race.id} — using empty data`);
      return emptyTRAQData();
    }
  }

  const res = await fetch(url, {
    headers: { 'User-Agent': 'RaceTrackerPro-TemplateSync/1.0' },
    signal: AbortSignal.timeout(15_000)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return parseTRAQHtml(await res.text(), race.selectors);
}

function emptyTRAQData() {
  return { date: null, startTime: null, location: null, distances: [] };
}

function parseTRAQHtml(html, selectors) {
  const $ = cheerio.load(html);

  const date      = $(selectors.date).first().attr('datetime')
                 || $(selectors.date).first().text().trim()
                 || null;
  const startTime = $(selectors.startTime).first().attr('title')
                 || $(selectors.startTime).first().text().trim()
                 || null;
  const location  = $(selectors.location).first().text().trim() || null;

  const distances = [];
  $(`${selectors.distancesTable} tr`).each((_, row) => {
    const cells = $(row).find('td, th').map((_, c) => $(c).text().trim()).get();
    if (cells.length >= 2) {
      const fee = parseFloat(cells[1].replace(/[^0-9.]/g, ''));
      if (!isNaN(fee)) distances.push({ name: cells[0], fee });
    }
  });

  return {
    date:      normaliseDate(date),
    startTime: normaliseTime(startTime),
    location,
    distances
  };
}

function normaliseDate(raw) {
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const d = new Date(raw);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return raw;
}

function normaliseTime(raw) {
  if (!raw) return null;
  const m = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return raw;
  return `${m[1].padStart(2, '0')}:${m[2]}:${m[3] || '00'}`;
}

// ─── Step 3: Compare ─────────────────────────────────────────────────────────

function compareTemplateToTRAQ(template, traqData) {
  const changes = [];

  const scalarFields = [
    { key: 'date',                  traqKey: 'date' },
    { key: 'defaultStartTime',      traqKey: 'startTime' },
    { key: 'metadata.baseLocation', traqKey: 'location' }
  ];

  for (const { key, traqKey } of scalarFields) {
    const parts   = key.split('.');
    const current = parts.length === 2 ? template[parts[0]][parts[1]] : template[key];
    const incoming = traqData[traqKey];
    if (incoming !== null && incoming !== undefined && incoming !== current) {
      changes.push({ field: key, old: current, new: incoming });
    }
  }

  if (traqData.distances.length > 0) {
    const currentJson = JSON.stringify(template.distances);
    const newJson     = JSON.stringify(traqData.distances);
    if (currentJson !== newJson) {
      changes.push({ field: 'distances', old: template.distances, new: traqData.distances });
    }
  }

  return changes;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n' + chalk.bold('🏃 RaceTracker Pro - Template Sync Tool'));
  console.log(chalk.bold('═'.repeat(48)));

  if (DRY_RUN) console.log(chalk.yellow('\n  DRY RUN — no files will be written\n'));
  if (CI)      console.log(chalk.cyan('\n  CI MODE — non-interactive\n'));

  // Step 1: Load templates
  header(1, 7, 'Loading existing templates...');
  const config = await loadConfig();

  const templates = [];
  for (const race of config.races) {
    const template = await loadTemplate(race.templateFile);
    templates.push({ config: race, template });
    const lastSync = template.lastSynced
      ? new Date(template.lastSynced).toLocaleDateString('en-AU')
      : 'never';
    ok(`${template.name} (last synced: ${lastSync})`);
  }

  console.log(chalk.gray(`\n  ${templates.length} templates loaded`));

  // TODO: Steps 2–7 added in subsequent tasks
  // Step 2: Fetch TRAQ data
  header(2, 7, 'Fetching TRAQ race data...');

  const fetched = [];
  for (const { config: race, template } of templates) {
    let traqData = null;
    let retries = 0;

    while (traqData === null) {
      try {
        traqData = await fetchTRAQData(race);
        ok(template.name);
      } catch (err) {
        fail(`${template.name} — ${err.message}`);

        if (CI) {
          warn('CI mode: skipping this race');
          traqData = emptyTRAQData();
          break;
        }

        const { action } = await prompts({
          type: 'select', name: 'action',
          message: 'What would you like to do?',
          choices: [
            { title: 'Retry',                     value: 'retry' },
            { title: 'Skip (keep existing data)', value: 'skip' },
            { title: 'Abort sync',                value: 'abort' }
          ]
        });
        if (action === 'abort') { console.log(chalk.red('\nAborted.')); process.exit(1); }
        if (action === 'skip')  { traqData = emptyTRAQData(); break; }
        retries++;
        if (retries > 3) { warn('Too many retries — skipping'); traqData = emptyTRAQData(); break; }
      }
    }

    fetched.push({ config: race, template, traqData });
  }

  // TODO: Steps 3–7
  // Step 3: Compare data
  header(3, 7, 'Comparing data...');

  const changeMap  = new Map();
  let totalChanged = 0;

  for (const { config: race, template, traqData } of fetched) {
    const changes = compareTemplateToTRAQ(template, traqData);
    changeMap.set(race.id, changes);

    if (changes.length > 0) {
      totalChanged++;
      ok(`${template.name} — ${chalk.yellow(changes.length + ' change(s) detected')}`);
      for (const c of changes) {
        const oldVal = typeof c.old === 'object' ? JSON.stringify(c.old) : c.old;
        const newVal = typeof c.new === 'object' ? JSON.stringify(c.new) : c.new;
        info(`${chalk.red(String(oldVal ?? '(none)'))} → ${chalk.green(String(newVal))}`);
      }
    } else {
      ok(`${template.name} — no changes`);
    }
  }

  console.log('\n' + chalk.bold('─'.repeat(48)));
  console.log(chalk.bold(`  SUMMARY: ${totalChanged} of ${fetched.length} templates have updates`));
  console.log(chalk.bold('─'.repeat(48)));

  if (totalChanged === 0) {
    console.log(chalk.green('\n  All templates are up to date. Nothing to do.'));
    process.exit(0);
  }

  // TODO: Steps 4–7
  console.log('\n' + chalk.yellow('  (Steps 4–7 not yet implemented)'));
}

main().catch(err => {
  console.error(chalk.red('\n  Fatal error:'), err.message);
  process.exit(1);
});
