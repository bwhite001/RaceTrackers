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
  console.log('\n' + chalk.yellow('  (Steps 2–7 not yet implemented)'));
}

main().catch(err => {
  console.error(chalk.red('\n  Fatal error:'), err.message);
  process.exit(1);
});
