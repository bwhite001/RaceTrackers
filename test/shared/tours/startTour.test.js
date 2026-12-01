import { describe, it, expect, vi, beforeEach } from 'vitest';

const drive = vi.fn();
const destroy = vi.fn();
vi.mock('driver.js', () => ({ driver: vi.fn(() => ({ drive, destroy })) }));
vi.mock('driver.js/dist/driver.css', () => ({}));

import { driver } from 'driver.js';
import { startTour, stopTour, hasSeenTour, isTourActive } from '../../../src/shared/tours/startTour.js';
import { TOURS } from '../../../src/shared/tours/tours.js';

describe('startTour', () => {
  beforeEach(() => {
    stopTour(); // module keeps the running tour between tests
    localStorage.clear();
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('startTour returns false and does not mark seen when no anchors exist', () => {
    expect(startTour('checkpoint')).toBe(false);
    expect(hasSeenTour('checkpoint')).toBe(false);
    expect(driver).not.toHaveBeenCalled();
  });

  it('startTour skips steps whose element is missing', () => {
    document.body.innerHTML = '<button aria-label="Export Results"></button>';
    expect(startTour('checkpoint')).toBe(true);
    const { steps } = driver.mock.calls[0][0];
    expect(steps).toHaveLength(1);
    expect(steps[0].element).toBe('[aria-label="Export Results"]');
    expect(drive).toHaveBeenCalled();
  });

  it('startTour takes focus out of inputs so the tour keys (Esc, arrows) work', () => {
    document.body.innerHTML = '<button aria-label="Export Results"></button><input id="rx-cp" />';
    document.getElementById('rx-cp').focus();
    startTour('checkpoint');
    expect(document.activeElement).toBe(document.body);
  });

  it('the highlighted element cannot be clicked through mid-tour', () => {
    document.body.innerHTML = '<button aria-label="Export Results"></button>';
    startTour('checkpoint');
    expect(driver.mock.calls[0][0].disableActiveInteraction).toBe(true);
  });

  it('starting a tour ends one still running', () => {
    document.body.innerHTML = '<button aria-label="Export Results"></button>';
    startTour('checkpoint');
    expect(destroy).not.toHaveBeenCalled();
    startTour('checkpoint');
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('stopTour ends the running tour, and is a no-op with none', () => {
    stopTour();
    document.body.innerHTML = '<button aria-label="Export Results"></button>';
    startTour('checkpoint');
    destroy.mockClear();
    stopTour();
    expect(destroy).toHaveBeenCalledTimes(1);
    stopTour();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('startTour marks the tour seen', () => {
    document.body.innerHTML = '<button aria-label="Export Results"></button>';
    startTour('checkpoint');
    expect(localStorage.getItem('rt-tour-seen:checkpoint')).toBe('1');
  });

  it('isTourActive follows the driver-active body class', () => {
    expect(isTourActive()).toBe(false);
    document.body.classList.add('driver-active');
    expect(isTourActive()).toBe(true);
    document.body.classList.remove('driver-active');
  });

  it('every TOURS step has a selector string and title', () => {
    expect(Object.keys(TOURS).sort()).toEqual(['baseStation', 'checkpoint', 'home', 'raceSetup']);
    for (const step of Object.values(TOURS).flat()) {
      expect(typeof step.element).toBe('string');
      expect(() => document.querySelector(step.element)).not.toThrow();
      expect(step.popover.title).toBeTruthy();
    }
  });
});
