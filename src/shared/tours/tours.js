// Guided tour steps (driver.js DriveStep shape), one array per screen.
// Selectors prefer existing aria-labels; data-tour attributes only where none exists.
const step = (element, title, description) => ({ element, popover: { title, description } });

export const TOURS = {
  home: [
    step('[data-tour="role-checkpoint"]', 'Checkpoint', "Pick this if you're at a checkpoint. You mark runners as they pass and call them in to base."),
    step('[data-tour="role-base"]', 'Base station', 'Pick this at base. You log radio calls and see the whole race.'),
    step('[data-tour="role-setup"]', 'Race setup', 'Create the race, runners and checkpoints before race day.'),
    step('[aria-label="Help"]', 'Help and tours', 'Each screen has its own tour. Open Help any time to replay this one or read the full guide.'),
  ],
  raceSetup: [
    step('[aria-label="Setup progress"]', 'Setup steps', 'Work through the steps in order. You can come back and edit later.'),
    step('[aria-label="Exit setup"]', 'Exit', 'Leave setup. Nothing is saved until the last step.'),
  ],
  checkpoint: [
    step('[data-tour="cp-stats"]', 'Your numbers', 'Passed, still to come, and how many runners you still need to call in to base.'),
    step('[aria-label="Checkpoint role"]', 'Your role', 'Marker records runners. Radio operator calls them in. Two people can share a checkpoint.'),
    step('[data-tour="cp-grid"]', 'Mark runners', "Tap a runner's number as they pass. It records the time straight away."),
    step('[aria-label="Checkpoint tabs"]', 'Tabs', 'Mark off, Callout (what to read to base) and Overview.'),
    step('[aria-label="Transfer Data"]', 'No network?', 'Hand results to base by QR code.'),
    step('[aria-label="Export Results"]', 'Export', "Save this checkpoint's results to a file."),
  ],
  baseStation: [
    step('[aria-label="Base station tabs"]', 'Tabs', 'Receive radio calls, overview, status, crews and reports.'),
    step('[data-tour="base-receive"]', 'Log a call', 'Type the checkpoint and runner numbers as base hears them.'),
    step('[aria-label="Import / Export"]', 'Import / Export', 'Bring in checkpoint files or QR transfers, and export results.'),
    step('[aria-label="Live Dashboard"]', 'Live dashboard', 'A big-screen view of the race for the base tent.'),
    step('[aria-label="Help"]', 'Help', 'Keyboard shortcuts, this tour, and the full guide.'),
  ],
};
