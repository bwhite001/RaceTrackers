#!/usr/bin/env node
/**
 * generate-guide.js
 * Reads playwright-report/journey-report.html, extracts passing tests,
 * and writes docs/guides/user-guide.md + docs/guides/user-guide.html
 * + docs/guides/assets/*.png
 *
 * Usage: node test/e2e/playwright/generate-guide.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { KEY_ACTIONS, WHERE_DID_IT_GO } from '../../../src/modules/base-operations/services/keymap.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');
const REPORT_PATH = path.join(ROOT, 'playwright-report', 'journey-report.html');
const OUT_DIR = path.join(ROOT, 'docs', 'guides');
const ASSETS_DIR = path.join(OUT_DIR, 'assets');

const SECTION_MAP = {
  'creates a new race from scratch and verifies the overview':           'setup',
  'step indicator advances correctly through setup wizard':              'setup',
  'back button on step 2 returns to race details with data preserved':   'setup',
  'race management page lists created races':                            'setup',
  'clicking a race opens its overview':                                  'setup',
  'creates a second race from the management page':                      'setup',
  'race overview shows correct runner and checkpoint counts':            'setup',
  'navigates to checkpoint and sees runner grid':                        'checkpoint',
  'marks off a single runner via the runner grid':                       'checkpoint',
  'marks off multiple runners via Quick Entry':                          'checkpoint',
  'switches to Callout Sheet tab':                                       'checkpoint',
  'switches to Overview tab and shows runner counts':                    'checkpoint',
  'can export checkpoint results':                                       'checkpoint',
  'navigates from race overview to a checkpoint':                        'checkpoint',
  'runner name/gender section appears after adding a range':             'setup',
  'waves step shows default wave and allows adding more':                'setup',
  'wave name and time fields are editable and save':                     'setup',
  'an 11 km field seen only at CP4 is not missed at CP1 to CP3':          'setup',
  'base backs the race up to a folder and a new device restores it':      'import-export',
  'base logs the crews and vehicles going to each checkpoint':           'base-crews',
  'base fixes the numbers it recorded at a checkpoint':                  'base-records',
  'a WICEN2 operator takes calls at base from the keyboard':             'wicen2',
  'home tour stays closed on first visit and opens from Help':          'help-tours',
  'checkpoint operator replays the checkpoint tour':                     'help-tours',
  'base station tour pauses the keyboard':                               'help-tours',
  'the race director turns WICEN2 keys off in Settings':                 'wicen2',
  'base lists who is missing at a checkpoint and who is out':            'wicen2',
  'base records a stopwatch finish, one time per runner':                'wicen2',
  'Records fits the tablet with 150 numbers at one checkpoint':          'base-records',
  'base sees the backup has stopped, keeps working, and fixes it':       'import-export',
  'callout sheet tab shows runners who passed but not called in':        'checkpoint',
  'pending count badge decrements when runner is called in':             'checkpoint',
  'home page landing shows the race management module card':             'navigation',
  'home page module cards are all accessible when no operation is active': 'navigation',
  'unknown routes redirect to home':                                     'navigation',
  'navigates from race overview to base station':                        'navigation',
  'shows protection modal when leaving active checkpoint operation':     'navigation',
  'allows navigation after confirming exit from active operation':       'navigation',
  'opens and closes the Settings modal':                                 'settings',
  'toggles dark mode on and off':                                        'settings',
  'settings persist after closing and reopening the modal':              'settings',
  'base station opens on Receive, ready for the first call':                  'base-station',
  'takes a call from CP1, then sees the runners on Overview':    'base-station',
  'records a DNF via the withdrawal dialog':                             'base-station',
  'opens Times by checkpoint in Reports':                                     'base-station',
  'switches to Reports tab and renders a report':                        'base-station',
  'exports base station data':                                           'base-station',
  'leaderboard tab shows group-by controls and empty state':             'leaderboard',
  'leaderboard grouping mode can be switched':                           'leaderboard',
  'export modal opens from base station header':                         'import-export',
  'downloads a race configuration JSON file':                            'import-export',
  'imports a race configuration and restores data':                      'import-export',
  'Phase 1 — Race Director creates race with 10 runners and 2 checkpoints': 'simulation',
  'Phase 2 — CP1 Volunteer marks runners 101–109 passed via quick entry':   'simulation',
  'Phase 3 — CP2 Volunteer marks runners 101, 103–109 passed (102 absent)': 'simulation',
  'Phase 4a — Base Station initialises and runner list loads (10 runners)':  'simulation',
  'Phase 4b — Records finish time 10:45:00 for batch 103–108':               'simulation',
  'Phase 4c — Records DNF for runner 102 (heat exhaustion)':                 'simulation',
  'Phase 4d — Marks runner 110 as DNS (non-starter)':                        'simulation',
  'Phase 4e — Records DNF for runner 101 (injured knee)':                    'simulation',
  'Phase 4f — Overview tab shows correct runner statuses':                   'simulation',
  'Phase 4g — Reports tab renders race summary':                             'simulation',
  // Transfer Data (QR device-to-device sync)
  'Transfer Data button appears in checkpoint header':                       'checkpoint',
  'navigates to transfer view and shows Send and Receive tabs':              'checkpoint',
  'shows empty state warning when no runners are marked off':                'checkpoint',
  'generates a QR code when marked runners are present':                    'checkpoint',
  'delta scope shows only entries newer than last share timestamp':          'checkpoint',
  'Receive tab shows scanner and file import fallback':                      'checkpoint',
  'back button returns to the checkpoint view':                              'checkpoint',
  'volunteer operates linked turnaround checkpoints from one interface':    'linked-checkpoints',
  'checkpoint opens in Marker mode by default':                             'split-role',
  'switching to Radio Operator mode replaces the runner grid with a scan zone': 'split-role',
  'switching back to Marker mode restores the runner grid':                 'split-role',
  'Share Batch button is visible in Marker mode with a QR icon':            'split-role',
  'Share Batch button is hidden in Radio Operator mode':                    'split-role',
  'Share Batch opens the batch share modal':                                'split-role',
  // VK4WIP redesign — Phase 1
  'home shows the three roles, the current race and Scan race QR code':     'navigation',
  'settings switches theme to sunlight and resets status colours to club colours': 'settings',
  'share race screen offers QR, download, email and copy':                  'settings',
  // VK4WIP redesign — Phases 2 & 3 (checkpoint)
  'mark off: change a time, unmark with undo, restore an unmarked runner':  'checkpoint-fixes',
  'a changed time base already has goes back on the callout sheet as a correction': 'checkpoint-fixes',
  'overview: undo call-in, reset, mark and clear DNS — each with undo':     'checkpoint-fixes',
  'busy block is read out in overs of five, each number ticked':            'checkpoint-fixes',
  // VK4WIP redesign — Phase 4 (base receive)
  'base receives a call in two blocks on a tablet without page scroll':     'base-receive',
  'base receives a call in two blocks on a phone':                          'base-receive',
  'base receive flags unknown, repeated, already-logged and unseen numbers': 'base-receive',
  'base clears a block with undo and cancels a call with two taps':         'base-receive',
  // VK4WIP redesign — Phase 5 (DNF / DNS, overview)
  'base marks a pasted list DNF with checks, clears one and undoes':        'base-status',
  'base overview shows tiles, checkpoint progress and current leaders':     'base-status',
  // VK4WIP redesign — Phase 6 (reports & data checks)
  'base resolves a duplicate and an out-of-order time until checks are clear': 'base-reports',
  'base reports show still on course, times by checkpoint and the call log': 'base-reports',
  // Validation fixes — Phase A (race-day safety, sharing)
  'overdue waits for the checkpoint to report':                             'base-status',
  'exact time does not move up-to':                                         'base-receive',
  'same-block edit is not a correction':                                    'checkpoint-fixes',
  'on course count matches report':                                         'base-status',
  'matrix keeps times for DNS runners':                                     'base-reports',
  'email share stays short':                                                'import-export',
  'import accepts octet-stream':                                            'import-export',
  // Validation fixes — Phase B (checkpoint)
  'header shows location and frequency in full':                            'checkpoint',
  'share batch lives in the app bar and covers no tiles':                   'checkpoint',
  'status line stays in view while the grid scrolls':                       'checkpoint',
  'stepper back to the original time reads Keep time':                      'checkpoint-fixes',
  'overview bar keeps DNS muted and labels each part':                      'checkpoint-fixes',
  'overview stepper is a draft until Save':                                 'checkpoint-fixes',
  // Validation fixes — Phase B (base)
  'exact time is pinned and a bad time keeps the block':                    'base-receive',
  'also in this call counts numbers to record':                             'base-receive',
  'a call with nothing to record is logged plainly':                        'base-receive',
  'rejected chips match receive and out list rows are not cut off':         'base-status',
  'withdrawal dialog uses 24-hour time and can be undone':                  'base-status',
  'reports undo stays with its list and says what it undoes':               'base-reports',
  'leaders flag open data issues':                                          'base-status',
  // Validation fixes — Phase C (styling)
  'locked buttons look locked':                                             'settings',
  'dark mode passes colour contrast':                                       'settings',
  'sunlight on the working screens':                                        'settings',
  'race setup fits a phone':                                                'setup',
  'footer names the club':                                                  'navigation',
  'mt glorious template matches the brief':                                 'setup',
  // Validation fixes — Phase D (coverage gaps)
  'receive flags a number not seen at the previous checkpoint':             'base-receive',
  'receive shows Closed once everyone is through':                          'base-receive',
  'receive takes an exact time typed as HH:MM':                             'base-receive',
  'receive draft survives a tab switch':                                    'base-receive',
  'a runner already DNF is rejected':                                       'base-status',
  'a DNS row is cleared and undone':                                        'base-status',
  'a DNF recorded at a checkpoint cannot be cleared at base':               'base-status',
  'identical duplicates merge':                                             'base-reports',
  'a time seen after DNF is removed':                                       'base-reports',
  'DNS is cleared from a check':                                            'base-reports',
  'an unknown bib is kept for review':                                      'base-reports',
  'a report prints':                                                        'base-reports',
  'read-out runs across two blocks in overs of three':                      'checkpoint-fixes',
  'settings cancel undoes the theme preview':                               'settings',
  'settings persist after reload':                                          'settings',
  'base overview, DNF / DNS and reports fit a phone':                       'base-status',
  'sheets trap focus and close on Escape':                                  'navigation',
  'status lines are polite live regions':                                   'navigation',
  'overdue banner is an alert':                                             'base-status',
  'undo bar clears itself after about six seconds':                         'navigation',
  // Validation fixes — Phase E
  'ask reminder':                                                           'base-receive',
  // Race-day fixes — Part A (corrections)
  'checkpoint corrections card':                                            'checkpoint-fixes',
  'unmarking a called-in runner is a not-passed correction':                'checkpoint-fixes',
  'base applies a correction':                                              'base-receive',
  'a normal call still skips a number base already has':                    'base-receive',
  // Race-day fixes — Part B (dynamic bibs)
  'checkpoint marks a bib not in the setup':                                'checkpoint',
  'base records a late entry and adds an unknown bib to the field':         'base-receive',
  'a race with bibs assigned on the day':                                   'setup',
  'the Mt Glorious template has no fixed bib range':                        'setup',
  'race edit changes frequency':                                            'setup',
  'an edited setup keeps marks already on a device':                        'setup',
  // Race-day fixes — Parts C / D (housekeeping)
  // 'no vet-out wording' is a regression check, deliberately not a guide section
  'success and passed look different':                                      'base-status',
  // Race-day fixes — Part E (missed runners)
  'base reminds a checkpoint of a runner it missed':                        'base-receive',
  'not seen there shows missed in the times table':                         'base-reports',
  'stand-down check before a checkpoint packs down':                        'base-receive',
  'checkpoint records a runner base says it missed':                        'checkpoint-fixes',
  'stand-down check puts a checked runner back on the missed list':         'base-receive',
};

const CHAPTERS = [
  { key: 'setup',         title: 'Setting Up a Race',          intro: 'Use these steps to create and manage races. This section covers the full setup wizard, runner ranges, checkpoints, waves, and the race overview.' },
  { key: 'checkpoint',    title: 'Running a Checkpoint',       intro: 'Steps for checkpoint volunteers. Covers opening a checkpoint, marking off runners individually and in bulk, reviewing counts, exporting data, and transferring data to another device via QR code.' },
  { key: 'base-station',  title: 'Operating the Base Station', intro: 'Steps for the base station operator. Record finish times, mark DNF/DNS runners, and review race-wide status from the Overview and Reports tabs.' },
  { key: 'base-receive',  title: 'Base Station: Receiving Calls', intro: 'Take a Scores Checkpoint call one checkpoint at a time: pick who is calling, take each number as it is read in its 5-minute block, check the coloured chips, and Complete. Undo, Clear and Cancel fix mistakes.' },
  { key: 'base-status',   title: 'Base Station: DNF, DNS and Overview', intro: 'Base keeps the race-wide out list. Mark runners DNF or DNS in bulk by typing or pasting numbers, check the warnings, and clear anyone who is back in. The Overview shows who is on course, overdue alerts, checkpoint progress and the current leaders.' },
  { key: 'base-reports',  title: 'Base Station: Reports and Data Checks', intro: 'Overdue runners, who is still on course, times by checkpoint and the call log — each as CSV or print. Needs attention lists duplicates, out-of-order times, skipped checkpoints, sightings after DNF / DNS, unknown bibs and impossible pace; resolve each in place, with Undo.' },
  { key: 'base-records',  title: 'Base Station: Fixing Recorded Numbers (Records)', intro: 'Records shows every number base holds for one checkpoint, by block, by number or by call, with what needs checking: duplicates, missed runners, wrong numbers and other checks. Fix a time, a mistyped number or the checkpoint one at a time or as a batch. Each change asks why, keeps history and has Undo.' },
  { key: 'base-crews',    title: 'Base Station: Crew & Vehicle Log', intro: 'For insurance, base logs which car went to each checkpoint, who was in it, and when it left home and arrived. Arrived now is one tap when an operator radios in. The log stays on the base device and is never in the race setup sent to volunteers.' },
  { key: 'wicen2',        title: 'Coming from WICEN2', intro: 'Base works from the keyboard the way WICEN2 did: type the checkpoint, the time and each number, pressing Enter after each, then Alt+U. The same Alt keys reach the same jobs, and a key whose job has moved says where it went. Hold Alt to see each button\'s key; Alt+H lists them all and prints a keyboard card for the base table.' },
  { key: 'help-tours',    title: 'Guided Tours', intro: 'Each screen has a short click-through tour. Tours never start on their own: tap Help (?) and Take the tour, or the Tour button on any screen.' },
  { key: 'leaderboard',   title: 'Race Leaderboard',           intro: 'View live race standings grouped by gender, wave, or overall. Switch between grouping modes and track leaders as finishers are recorded.' },
  { key: 'import-export', title: 'Importing & Exporting Data', intro: 'Transfer race configurations and results between devices. Export from the base station header or race management page; import to restore a race.', notes: 'file-backup.md' },
  { key: 'navigation',    title: 'Navigating the App',         intro: 'How to move between modules, what to expect on the home screen, and how the app protects active operations from accidental navigation.' },
  { key: 'settings',      title: 'Settings',                   intro: 'Personalise the app. Toggle dark mode and understand how preferences are saved.' },
  { key: 'simulation',    title: 'Complete Race Walkthrough',  intro: 'A full end-to-end race simulation: race director creates the race, checkpoint volunteers mark off runners, and the base station records finish times and statuses.' },
  { key: 'linked-checkpoints', title: 'Linked Checkpoints (Turnaround Point)', intro: 'How to operate two checkpoints at the same physical location — for example, an out-and-back turnaround where CP1 (outbound) and CP4 (return) are staffed by the same volunteers. Covers the checkpoint picker, dual view, tab switching, and cross-checkpoint overview.' },
  { key: 'checkpoint-fixes', title: 'Checkpoint: Fixing Mistakes and Reading Out', intro: 'Change a time, unmark and restore a runner, send corrections to base, fix anything from Overview, and read a busy block to base one over at a time. Every change has Undo.' },
  { key: 'split-role', title: 'Split-Role Checkpoint Operations', intro: 'How two operators can share one checkpoint — a Marker records runner times and shares batches via QR code, while a Radio Operator scans the QR and calls runners in to base.' },
];

// "Coming from WICEN2" reference, generated from the keymap table so the guide,
// the shortcut sheet and the keys themselves can't drift apart.
function wicen2Reference() {
  const md = [
    '### Entering a call, as in WICEN2', '',
    'Type the checkpoint, Enter, the time, Enter, then each number followed by Enter. Alt+U completes the call.', '',
    '`1 ⏎ 0815 ⏎ 129 ⏎ 136 ⏎ … Alt+U`', '',
    '- Enter on the Time box without typing keeps the time shown (the next block).',
    '- A time on a 5-minute mark selects that block; any other time is kept exactly as typed.',
    '- Shift+Tab goes back to Time, twice to CheckPt. Esc clears the typed number; it never cancels the call.',
    '- Typing a different checkpoint while a call has numbers completes that call (with Undo) and opens the new one.',
    '- Alt+Shift+letter works as well as Alt+letter, for any browser that keeps an Alt key for itself.',
    '- Hold Alt to see each button\'s key. Alt+H (or ?) lists every key and prints a keyboard card for the base table.',
    '- On a touch-only tablet the screens look as before: the CheckPt box and key hints appear once a keyboard is used.', '',
    '### WICEN2 keys', '',
    '| Key | WICEN2 | RaceTracker |', '|---|---|---|',
    ...KEY_ACTIONS.map(a => `| Alt+${a.letter} | ${a.wicen2} | ${a.message ?? a.here} |`), '',
    '### Where did it go?', '',
    '| WICEN2 | RaceTracker |', '|---|---|',
    ...WHERE_DID_IT_GO.map(w => `| ${w.wicen2} | ${w.here} |`), '',
    'Nothing changes on air: the radio procedure is the same.', '',
  ];
  const table = (head, rows) => `<table class="ref"><thead><tr>${head.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const li = md.filter(l => l.startsWith('- ')).map(l => `<li>${escapeHtml(l.slice(2))}</li>`).join('');
  const html = `<section class="task radio">
<h3>Entering a call, as in WICEN2</h3>
<p>Type the checkpoint, Enter, the time, Enter, then each number followed by Enter. Alt+U completes the call.</p>
<p><code>1 ⏎ 0815 ⏎ 129 ⏎ 136 ⏎ … Alt+U</code></p>
<ul>${li}</ul>
<h3>WICEN2 keys</h3>
${table(['Key', 'WICEN2', 'RaceTracker'], KEY_ACTIONS.map(a => [`Alt+${a.letter}`, a.wicen2, a.message ?? a.here]))}
<h3>Where did it go?</h3>
${table(['WICEN2', 'RaceTracker'], WHERE_DID_IT_GO.map(w => [w.wicen2, w.here]))}
<p>Nothing changes on air: the radio procedure is the same.</p>
</section>`;
  return { md: md.join('\n'), html };
}

// Radio wording is deliberately kept out of the app screens (VK4WIP redesign);
// it lives here, appended to the guide. Kept in docs/guides/ (tracked), so CI's
// fresh checkout has it.
const RADIO_PROCEDURE = path.join(ROOT, 'docs', 'guides', 'radio-procedure.md');
const RADIO_CHAPTER = {
  key: 'radio-procedure',
  title: 'Radio Procedure (WICEN)',
  intro: 'What to say on air. The app never shows radio wording — use these notes alongside the Callout sheet, Read-out and base Receive screens.',
};

/** A chapter's hand-written notes (docs/guides/<file>), from its first "## …". Missing → fail loudly. */
function chapterNotes(ch) {
  if (!ch.notes) return '';
  const file = path.join(ROOT, 'docs', 'guides', ch.notes);
  if (!fs.existsSync(file)) throw new Error(`Missing ${path.relative(ROOT, file)} - the ${ch.title} chapter notes are built from it`);
  const md = fs.readFileSync(file, 'utf8');
  const i = md.indexOf('\n## ');
  return i >= 0 ? md.slice(i + 1).trim() : '';
}

/** Sections from "## …" onward of radio-procedure.md (drops its own title and preamble). */
function radioProcedureMarkdown() {
  // Fail loudly: a missing file would publish a guide without its radio chapter
  if (!fs.existsSync(RADIO_PROCEDURE)) throw new Error(`Missing ${path.relative(ROOT, RADIO_PROCEDURE)} - the Radio Procedure chapter is built from it`);
  const md = fs.readFileSync(RADIO_PROCEDURE, 'utf8');
  const i = md.indexOf('\n## ');
  return i >= 0 ? md.slice(i + 1).trim() : '';
}

/** Minimal markdown → HTML for the radio notes: ## headings, lists, paragraphs, **bold**. */
function radioProcedureHtml(md) {
  const inline = (t) => escapeHtml(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const line of md.split('\n')) {
    const h = line.match(/^##\s+(.*)/);
    const ul = line.match(/^-\s+(.*)/);
    const ol = line.match(/^\d+\.\s+(.*)/);
    if (h) { close(); out.push(`<h3>${inline(h[1])}</h3>`); }
    else if (ul || ol) {
      const tag = ul ? 'ul' : 'ol';
      if (list !== tag) { close(); out.push(`<${tag}>`); list = tag; }
      out.push(`<li>${inline((ul || ol)[1])}</li>`);
    } else if (line.trim()) { close(); out.push(`<p>${inline(line)}</p>`); }
    else close();
  }
  close();
  return out.join('\n');
}

function slugify(str) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function unescapeHtml(str) {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function extractPassingTests(html) {
  const tests = [];
  const re = /<article class="test pass">([\s\S]*?)<\/article>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const block = m[1];
    const titleMatch = block.match(/class="test-title">([^<]+)<\/h3>/);
    const descMatch  = block.match(/class="test-description">([^<]+)<\/p>/);
    // Extract { dataUri, label } pairs — src and alt are always adjacent in reporter output
    const figRe = /<img src="(data:image\/(?:png|jpeg);base64,[^"]+)" alt="([^"]+)"/g;
    const allScreenshots = [];
    let im;
    while ((im = figRe.exec(block)) !== null) {
      allScreenshots.push({ dataUri: im[1], label: unescapeHtml(im[2]) });
    }
    // Keep only the "after-step" captures: labels like "01-B Step title"
    // These show the result state the user should see after each action.
    const screenshots = allScreenshots.filter(s => /^\d{2}-B /.test(s.label))
      .map(s => ({ dataUri: s.dataUri, label: s.label.replace(/^\d{2}-B /, '') }));
    if (titleMatch) {
      tests.push({
        title: titleMatch[1].trim(),
        description: descMatch ? descMatch[1].trim() : '',
        screenshots,
      });
    }
  }
  return tests;
}

function saveScreenshot(dataUri, filename) {
  // Strip MIME prefix regardless of image type (png or jpeg)
  const base64 = dataUri.replace(/^data:image\/(?:png|jpeg);base64,/, '');
  // Preserve the correct extension based on MIME type
  const ext = dataUri.startsWith('data:image/jpeg') ? 'jpg' : 'png';
  const finalName = filename.replace(/\.png$/, `.${ext}`);
  fs.writeFileSync(path.join(ASSETS_DIR, finalName), Buffer.from(base64, 'base64'));
  return `assets/${finalName}`;
}

function main() {
  if (!fs.existsSync(REPORT_PATH)) {
    console.error(`ERROR: ${REPORT_PATH} not found.\nRun: npm run test:e2e first.`);
    process.exit(1);
  }

  fs.mkdirSync(ASSETS_DIR, { recursive: true });

  const html = fs.readFileSync(REPORT_PATH, 'utf8');
  const tests = extractPassingTests(html);
  console.log(`Found ${tests.length} passing tests.`);

  const chapters = {};
  for (const ch of CHAPTERS) chapters[ch.key] = [];

  for (const test of tests) {
    const chapter = SECTION_MAP[test.title];
    if (!chapter) {
      console.warn(`  WARN: no chapter mapping for "${test.title}" — skipping`);
      continue;
    }
    const screenshotPaths = test.screenshots.map((shot, i) => {
      const filename = `${slugify(test.title)}-step-${String(i + 1).padStart(2, '0')}.png`;
      return { path: saveScreenshot(shot.dataUri, filename), label: shot.label };
    });
    chapters[chapter].push({ ...test, screenshotPaths });
  }

  // ── Completeness check ────────────────────────────────────────────────
  const found = new Set(tests.map(t => t.title));
  const missing = Object.keys(SECTION_MAP).filter(t => !found.has(t));
  if (missing.length) {
    console.warn(`\nWARN: ${missing.length} mapped test(s) not found in report (maybe skipped or renamed):`);
    missing.forEach(t => console.warn(`  - "${t}"`));
  }

  // ── Markdown ──────────────────────────────────────────────────────────
  const mdLines = [
    '# RaceTracker Pro — User Guide',
    '',
    '> This guide is auto-generated from the Playwright journey tests.',
    '> Screenshots show the actual app at each key step.',
    '> Regenerate with: `npm run generate:guide`',
    '',
  ];

  for (const ch of CHAPTERS) {
    const items = chapters[ch.key];
    if (!items.length) continue;
    mdLines.push(`## ${ch.title}`, '', ch.intro, '');
    if (ch.key === 'wicen2') mdLines.push(wicen2Reference().md);
    const notes = chapterNotes(ch);
    if (notes) mdLines.push(notes.replace(/^## /gm, '### '), '');
    for (const test of items) {
      mdLines.push(`### ${capitalize(test.title)}`, '', unescapeHtml(test.description), '');
      for (const { path, label } of test.screenshotPaths) {
        mdLines.push(`**${unescapeHtml(label)}**`, '', `![${unescapeHtml(label)}](${path})`, '');
      }
    }
  }

  const radioMd = radioProcedureMarkdown();
  if (radioMd) {
    mdLines.push(`## ${RADIO_CHAPTER.title}`, '', RADIO_CHAPTER.intro, '', radioMd.replace(/^## /gm, '### '), '');
  }

  fs.writeFileSync(path.join(OUT_DIR, 'user-guide.md'), mdLines.join('\n'), 'utf8');
  console.log('Written: docs/guides/user-guide.md');

  // ── HTML ──────────────────────────────────────────────────────────────
  const chapterBlocks = [];
  for (const ch of CHAPTERS) {
    const items = chapters[ch.key];
    if (!items.length) continue;
    let block = `<div id="${ch.key}">\n<h2>${ch.title}</h2>\n<p class="chapter-intro">${ch.intro}</p>\n`;
    if (ch.key === 'wicen2') block += `${wicen2Reference().html}\n`;
    const notes = chapterNotes(ch);
    if (notes) block += `<section class="task radio">\n${radioProcedureHtml(notes)}\n</section>\n`;
    for (const test of items) {
      const desc = escapeHtml(unescapeHtml(test.description));
      block += `<section class="task">\n<h3>${capitalize(test.title)}</h3>\n<p class="description">${desc}</p>\n<div class="steps">\n`;
      for (const { path, label } of test.screenshotPaths) {
        const escapedLabel = escapeHtml(unescapeHtml(label));
        block += `<div class="step"><p class="step-instruction">${escapedLabel}</p><img src="${path}" alt="${escapedLabel}" loading="lazy"></div>\n`;
      }
      block += `</div>\n</section>\n`;
    }
    block += `</div>`;
    chapterBlocks.push(block);
  }

  if (radioMd) {
    chapterBlocks.push(`<div id="${RADIO_CHAPTER.key}">\n<h2>${RADIO_CHAPTER.title}</h2>\n<p class="chapter-intro">${RADIO_CHAPTER.intro}</p>\n<section class="task radio">\n${radioProcedureHtml(radioMd)}\n</section>\n</div>`);
  }

  const tocLinks = [...CHAPTERS.filter(ch => chapters[ch.key].length), ...(radioMd ? [RADIO_CHAPTER] : [])]
    .map(ch => `  <a href="#${ch.key}">${ch.title}</a>`)
    .join('\n');

  const finalHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>RaceTracker Pro — User Guide</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, sans-serif; background: #f8fafc; color: #1e293b; line-height: 1.6; }
  .page-header { background: #1e3a5f; color: #fff; padding: 24px 32px; }
  .page-header h1 { font-size: 1.5rem; }
  .page-header p { font-size: .9rem; opacity: .8; margin-top: 4px; }
  nav.toc { background: #fff; border-bottom: 1px solid #e2e8f0; padding: 12px 32px; }
  nav.toc a { color: #1e3a5f; text-decoration: none; margin-right: 20px; font-size: .9rem; font-weight: 500; }
  nav.toc a:hover { text-decoration: underline; }
  main { max-width: 960px; margin: 0 auto; padding: 32px 24px; }
  h2 { font-size: 1.3rem; color: #1e3a5f; margin: 40px 0 8px; border-bottom: 2px solid #1e3a5f; padding-bottom: 6px; }
  .chapter-intro { color: #475569; margin-bottom: 24px; font-size: .95rem; }
  .task { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px 24px; margin-bottom: 20px; }
  .task h3 { font-size: 1rem; color: #0f172a; margin-bottom: 10px; }
  .task .description { color: #475569; font-size: .9rem; margin-bottom: 16px; }
  .filmstrip { display: flex; gap: 12px; overflow-x: auto; padding-bottom: 8px; }
  .filmstrip figure { flex: 0 0 auto; text-align: center; }
  .filmstrip img { width: 260px; border-radius: 6px; border: 1px solid #e2e8f0; display: block; }
  .filmstrip figcaption { font-size: .75rem; color: #94a3b8; margin-top: 4px; }
  .steps { display: flex; flex-direction: column; gap: 24px; }
  .step { display: flex; flex-direction: column; gap: 8px; }
  .step-instruction { font-weight: 600; font-size: .95rem; color: #1e293b; margin: 0; }
  .step img { max-width: 100%; width: 640px; border-radius: 8px; border: 1px solid #e2e8f0; display: block; }
  table.ref { border-collapse: collapse; width: 100%; font-size: .85rem; margin-bottom: 12px; } table.ref th, table.ref td { border-bottom: 1px solid #e2e8f0; padding: 4px 8px; text-align: left; }
  .radio h3 { margin: 16px 0 6px; } .radio ul, .radio ol { margin: 0 0 8px 20px; font-size: .9rem; } .radio p { font-size: .9rem; margin-bottom: 8px; }
  .page-footer { text-align: center; padding: 24px; font-size: .75rem; color: #94a3b8; border-top: 1px solid #e2e8f0; margin-top: 40px; }
  @media (max-width: 640px) { .step img { width: 100%; } main { padding: 16px; } }
</style>
</head>
<body>
<header class="page-header">
  <h1>&#x26A1; RaceTracker Pro — User Guide</h1>
  <p>Auto-generated from Playwright journey tests &bull; All roles combined</p>
</header>
<nav class="toc">
${tocLinks}
</nav>
<main>
${chapterBlocks.join('\n')}
</main>
<footer class="page-footer">Generated by generate-guide.js &bull; Regenerate with <code>npm run generate:guide</code></footer>
</body>
</html>`;

  fs.writeFileSync(path.join(OUT_DIR, 'user-guide.html'), finalHtml, 'utf8');
  console.log('Written: docs/guides/user-guide.html');

  const imgCount = fs.readdirSync(ASSETS_DIR).filter(f => f.endsWith('.png') || f.endsWith('.jpg')).length;
  console.log(`Written: ${imgCount} screenshots to docs/guides/assets/`);
  console.log('\nDone! Open docs/guides/user-guide.html in a browser.');
}

main();
