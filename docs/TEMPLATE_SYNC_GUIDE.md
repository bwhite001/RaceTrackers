# Template Sync Guide

For race coordinators who need to update race data before the season.

## When to Run

- **Pre-season**: 1–2 weeks before registration opens
- **Mid-season**: If TRAQ announces changes (date, venue, fees)

The script also runs automatically via GitHub Actions on 1 January each year.

## How to Run Locally

```bash
# 1. Pull latest code
git pull origin main

# 2. Preview changes without writing anything
npm run sync-templates:dry

# 3. Run the full sync (with prompts)
npm run sync-templates

# 4. Review the commit
git diff HEAD~1

# 5. Push to GitHub (Vercel auto-deploys in ~2 minutes)
git push origin main
```

## What Gets Updated

The script ONLY updates these fields per template:
- `date` — next scheduled race date from TRAQ
- `defaultStartTime` — race start time from TRAQ
- `distances` — distance options and entry fees from TRAQ
- `metadata.baseLocation` — event venue from TRAQ
- `checkpoints[*].location` — GPS coordinates from the GPX file
- `lastSynced` — timestamp of this sync

It never modifies: operator callsigns, frequencies, equipment lists, historical dates, notes, or any checkpoint metadata.

## GPX Updates

The script pauses at step 4 to give you a chance to update GPX route files.

1. Open the AllTrails link shown in the terminal
2. Run the GPX extractor: `node scripts/extract-alltrails-gpx.js <alltrails-url> <race-id>`
3. The GPX is placed automatically in `src/data/templates/gpx/`
4. Return to the terminal and press Enter to continue

GPX files are optional — if you skip them, existing checkpoint coordinates are kept.

## Updating Selectors

If TRAQ changes their website layout, scraping will return empty data. To fix:

1. Open the TRAQ page in your browser
2. Right-click the date/time/location → Inspect
3. Find the CSS class or selector for the element
4. Update `scripts/sync-config.json` — the `selectors` block for that race
5. Re-run: `npm run sync-templates:dry`

## Troubleshooting

**TRAQ page can't be fetched:**
Select "Skip" to keep existing data for that race.

**Scraper returns wrong data:**
See "Updating Selectors" above.

**GPX coordinates look wrong:**
Re-download the GPX using `extract-alltrails-gpx.js`. Make sure it's the correct race route.

**Git commit fails:**
Template files are still written to disk. Commit manually:

```bash
git add src/data/templates/
git commit -m "chore: manual template update"
```
