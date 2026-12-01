import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { TOURS } from './tours.js';

const key = (name) => `rt-tour-seen:${name}`;

export const hasSeenTour = (name) => localStorage.getItem(key(name)) === '1';
export const markTourSeen = (name) => localStorage.setItem(key(name), '1');

// driver.js puts this class on <body> while a tour is running.
export const isTourActive = () => document.body.classList.contains('driver-active');

let active = null; // the running driver.js instance, if any

/** End the running tour (no-op if none). Called on route change so a tour never outlives its screen. */
export function stopTour() {
  const tour = active;
  active = null;
  tour?.destroy();
}

/** Start a tour, skipping steps whose element isn't on screen. Returns false if nothing to show. */
export function startTour(name) {
  const steps = (TOURS[name] ?? []).filter((s) => document.querySelector(s.element));
  if (steps.length === 0) return false;
  stopTour();
  // driver.js ignores Esc/arrows while focus is in an input or tablist (e.g. base's CheckPt box)
  document.activeElement?.blur?.();
  const tour = driver({
    showProgress: true,
    disableActiveInteraction: true, // a tap on the highlighted card must not navigate mid-tour
    steps,
    onDestroyed: () => { if (active === tour) active = null; },
  });
  active = tour;
  tour.drive();
  markTourSeen(name);
  return true;
}
