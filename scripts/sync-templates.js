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
import { XMLParser } from 'fast-xml-parser';
import { execSync } from 'child_process';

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

// ─── Steps 4–5: GPX parsing ──────────────────────────────────────────────────

const XML_PARSER = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });

function parseGPX(gpxString) {
  const doc = XML_PARSER.parse(gpxString);
  const gpx = doc.gpx || {};

  const rawWpts   = gpx.wpt ? (Array.isArray(gpx.wpt) ? gpx.wpt : [gpx.wpt]) : [];
  const waypoints = rawWpts.map(w => ({
    lat:  parseFloat(w['@_lat']),
    lon:  parseFloat(w['@_lon']),
    name: w.name || ''
  }));

  const trk        = gpx.trk    ? (Array.isArray(gpx.trk)    ? gpx.trk[0]    : gpx.trk)    : null;
  const trkseg     = trk?.trkseg ? (Array.isArray(trk.trkseg) ? trk.trkseg[0] : trk.trkseg) : null;
  const rawTrk     = trkseg?.trkpt ? (Array.isArray(trkseg.trkpt) ? trkseg.trkpt : [trkseg.trkpt]) : [];
  const trackPoints = rawTrk.map(p => ({
    lat: parseFloat(p['@_lat']),
    lon: parseFloat(p['@_lon'])
  }));

  return { waypoints, trackPoints };
}

function extractFromWaypoints(waypoints, count) {
  return waypoints.slice(0, count).map((w, i) => ({
    number: i + 1,
    location: `${w.lat.toFixed(6)}, ${w.lon.toFixed(6)}`
  }));
}

function distributeEvenly(trackPoints, count) {
  const interval = Math.floor(trackPoints.length / (count + 1));
  return Array.from({ length: count }, (_, i) => {
    const pt = trackPoints[(i + 1) * interval] || trackPoints[trackPoints.length - 1];
    return { number: i + 1, location: `${pt.lat.toFixed(6)}, ${pt.lon.toFixed(6)}` };
  });
}

async function tryDownloadGPX(gpxPath, downloadUrl) {
  if (!downloadUrl) return false;
  try {
    info(`Downloading GPX from ${downloadUrl}`);
    const res = await fetch(downloadUrl, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await fs.writeFile(gpxPath, await res.text(), 'utf-8');
    ok(`GPX downloaded to ${gpxPath}`);
    return true;
  } catch (err) {
    warn(`GPX download failed: ${err.message}`);
    return false;
  }
}

async function processGPX(race, template) {
  const gpxPath = path.join(ROOT, race.gpxFile);
  let gpxExists = false;
  try { await fs.access(gpxPath); gpxExists = true; } catch { /* not found */ }

  if (!gpxExists) {
    warn(`GPX not found: ${race.gpxFile}`);

    if (CI) {
      const downloaded = await tryDownloadGPX(gpxPath, race.gpxDownloadUrl);
      if (!downloaded) {
        warn('CI mode: keeping existing checkpoint coordinates');
        return null;
      }
    } else {
      if (race.alltrailsUrl) info(`AllTrails: ${race.alltrailsUrl}`);
      info('Run: node scripts/extract-alltrails-gpx.js <url> <race-id>');
      info('Then place the GPX at the path above and continue.');

      const { action } = await prompts({
        type: 'select', name: 'action',
        message: 'GPX not found — what would you like to do?',
        choices: [
          { title: "I've placed the GPX file — continue", value: 'continue' },
          { title: 'Skip GPX update for this race',        value: 'skip' },
          { title: 'Abort sync',                           value: 'abort' }
        ]
      });
      if (action === 'abort') { console.log(chalk.red('\nAborted.')); process.exit(1); }
      if (action === 'skip')  return null;

      try { await fs.access(gpxPath); } catch {
        warn('GPX still not found — skipping');
        return null;
      }
    }
  }

  const { waypoints, trackPoints } = parseGPX(await fs.readFile(gpxPath, 'utf-8'));
  const count = template.checkpoints.length;

  if (waypoints.length >= count) {
    ok(`${template.name}: ${waypoints.length} waypoints → Strategy A`);
    return extractFromWaypoints(waypoints, count);
  }

  if (trackPoints.length === 0) {
    warn(`${template.name}: GPX has no usable track or waypoints — skipping`);
    return null;
  }

  if (CI) {
    ok(`${template.name}: distributing ${count} checkpoints along ${trackPoints.length}-pt track`);
    return distributeEvenly(trackPoints, count);
  }

  const { strategy } = await prompts({
    type: 'select', name: 'strategy',
    message: `No matching waypoints for ${template.name} — choose strategy:`,
    choices: [
      { title: `Distribute ${count} checkpoints evenly along route`, value: 'distribute' },
      { title: 'Keep existing checkpoint coordinates',               value: 'keep' }
    ]
  });
  if (strategy === 'distribute') {
    const coords = distributeEvenly(trackPoints, count);
    ok(`${template.name}: distributed ${count} checkpoints`);
    coords.forEach(c => info(`CP${c.number}: ${c.location}`));
    return coords;
  }
  return null;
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

// ─── Step 7: Write + commit ───────────────────────────────────────────────────

async function writeTemplates(proposedTemplates) {
  for (const { race, updated } of proposedTemplates) {
    const fullPath = path.join(ROOT, race.templateFile);
    await fs.writeFile(fullPath, JSON.stringify(updated, null, 2) + '\n');
    ok(`${race.templateFile} written`);
  }
  for (const { race, updated } of proposedTemplates) {
    const reloaded = JSON.parse(await fs.readFile(path.join(ROOT, race.templateFile), 'utf-8'));
    if (reloaded.id !== updated.id) throw new Error(`Validation failed for ${race.id}`);
  }
  ok('All template files validated');
}

function buildCommitMessage(proposedTemplates, today) {
  const lines = proposedTemplates
    .filter(({ changes, gpxCoords }) => changes.length > 0 || (gpxCoords?.length > 0))
    .map(({ race, changes, gpxCoords }) => {
      const parts = changes.map(c => {
        const val = typeof c.new === 'object' ? JSON.stringify(c.new) : c.new;
        return `${c.field} → ${val}`;
      });
      if (gpxCoords?.length > 0) parts.push(`${gpxCoords.length} CP coords updated`);
      return `  - ${race.id}: ${parts.join(', ')}`;
    });

  const syncTime = new Date().toLocaleString('en-AU', { timeZone: 'Australia/Brisbane' });

  return [
    `chore: update race templates (${today})`,
    '',
    ...lines,
    '',
    'Data sources:',
    '  - TRAQ website: https://www.traq.org.au/',
    `  - Synced: ${syncTime} AEST`,
    '',
    'Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>'
  ].join('\n');
}

async function bumpPatchVersion() {
  const pkgPath = path.join(ROOT, 'package.json');
  const pkg     = JSON.parse(await fs.readFile(pkgPath, 'utf-8'));
  const parts   = pkg.version.split('.').map(Number);
  parts[2]     += 1;
  pkg.version   = parts.join('.');
  await fs.writeFile(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  ok(`Version bumped to ${pkg.version}`);
  return pkg.version;
}

function gitExec(cmd) {
  execSync(cmd, { cwd: ROOT, stdio: 'pipe' });
}

// ─── Step 6: Diff display ────────────────────────────────────────────────────

function formatDiff(proposedTemplates) {
  let out = '\n' + chalk.bold('─'.repeat(60)) + '\n';
  out += chalk.bold('  PROPOSED CHANGES') + '\n';
  out += chalk.bold('─'.repeat(60)) + '\n\n';

  let anyChanges = false;

  for (const { race, changes, gpxCoords } of proposedTemplates) {
    const hasGpx = gpxCoords && gpxCoords.length > 0;
    if (changes.length === 0 && !hasGpx) continue;
    anyChanges = true;

    out += chalk.cyan(`  ${race.id}.json:\n\n`);

    for (const c of changes) {
      const oldVal = typeof c.old === 'object' ? JSON.stringify(c.old) : c.old;
      const newVal = typeof c.new === 'object' ? JSON.stringify(c.new) : c.new;
      out += chalk.red(`  -  "${c.field}": ${JSON.stringify(oldVal ?? null)}\n`);
      out += chalk.green(`  +  "${c.field}": ${JSON.stringify(newVal)}\n\n`);
    }

    if (hasGpx) {
      out += chalk.gray(`  ~  "checkpoints": [\n`);
      for (const coord of gpxCoords) {
        out += chalk.green(`  +    CP${coord.number} location → ${coord.location}\n`);
      }
      out += chalk.gray(`  ~  ]\n\n`);
    }
  }

  if (!anyChanges) out += chalk.gray('  No changes to display.\n');
  out += chalk.bold('─'.repeat(60)) + '\n';
  return out;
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
  // Step 4: GPX route check
  header(4, 7, 'GPX route check...');

  const gpxUpdates = new Map();
  for (const { config: race, template } of fetched) {
    const coords = await processGPX(race, template);
    gpxUpdates.set(race.id, coords);
  }

  // Step 5: Prepare proposed changes (merge TRAQ + GPX)
  header(5, 7, 'Preparing proposed changes...');

  const proposedTemplates = fetched.map(({ config: race, template, traqData }) => {
    const updated   = JSON.parse(JSON.stringify(template));
    const changes   = changeMap.get(race.id);
    const gpxCoords = gpxUpdates.get(race.id);

    for (const c of changes) {
      if (c.field === 'metadata.baseLocation') {
        updated.metadata.baseLocation = c.new;
      } else if (c.field === 'distances') {
        updated.distances = c.new;
      } else {
        updated[c.field] = c.new;
      }
    }

    if (gpxCoords) {
      for (const coord of gpxCoords) {
        const cp = updated.checkpoints.find(c => c.number === coord.number);
        if (cp) cp.location = coord.location;
      }
    }

    updated.lastSynced = new Date().toISOString();
    return { race, template, updated, changes, gpxCoords };
  });

  // TODO: Steps 6–7
  // Step 6: Show diff and confirm
  header(6, 7, 'Review proposed changes...');

  console.log(formatDiff(proposedTemplates));

  if (DRY_RUN) {
    console.log(chalk.yellow('  DRY RUN — skipping write and commit.\n'));
    process.exit(0);
  }

  if (!CI) {
    const { apply } = await prompts({
      type: 'confirm', name: 'apply',
      message: 'Apply these changes?',
      initial: true
    });
    if (!apply) {
      console.log(chalk.yellow('\n  Cancelled — no changes made.'));
      process.exit(0);
    }
  } else {
    info('CI mode: auto-applying changes');
  }

  // TODO: Step 7
  // Step 7: Write and commit
  header(7, 7, 'Writing templates and committing...');

  await writeTemplates(proposedTemplates);

  const today     = new Date().toISOString().slice(0, 10);
  const commitMsg = buildCommitMessage(proposedTemplates, today);

  if (CI) {
    const newVersion = await bumpPatchVersion();
    const tag        = `v${newVersion}`;

    gitExec('git config user.email "github-actions[bot]@users.noreply.github.com"');
    gitExec('git config user.name "github-actions[bot]"');
    gitExec('git add src/data/templates/ package.json');
    gitExec(`git commit -m ${JSON.stringify(commitMsg)}`);
    gitExec(`git tag -a ${tag} -m "Template sync ${today}"`);
    gitExec('git push origin main --follow-tags');

    ok(`Tagged ${tag} and pushed to main`);
  } else {
    gitExec('git add src/data/templates/');
    gitExec(`git commit -m ${JSON.stringify(commitMsg)}`);
  }

  console.log(chalk.green.bold('\n  ✓ Done! Templates updated and committed.'));

  if (!CI) {
    console.log(chalk.bold('\n  Next steps:'));
    console.log('  1. Review: ' + chalk.cyan('git diff HEAD~1'));
    console.log('  2. Push:   ' + chalk.cyan('git push origin main'));
    console.log('  3. Vercel auto-deploys within 2 minutes\n');
  }
}

main().catch(err => {
  console.error(chalk.red('\n  Fatal error:'), err.message);
  process.exit(1);
});
