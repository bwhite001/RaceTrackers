import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../../src/shared/tours/startTour', () => ({
  startTour: vi.fn(() => true),
  hasSeenTour: (name) => localStorage.getItem(`rt-tour-seen:${name}`) === '1',
}));

vi.mock('../../../src/store/useRaceStore', () => {
  const state = { getAllRaces: async () => [], setSelectedRaceForMode: vi.fn(), settings: {}, currentRace: null };
  const useRaceStore = (sel) => (sel ? sel(state) : state);
  useRaceStore.getState = () => state;
  return { useRaceStore, default: useRaceStore };
});

import { startTour } from '../../../src/shared/tours/startTour';
import LandingPage from '../../../src/components/Home/LandingPage';

const renderPage = () => render(<MemoryRouter><LandingPage /></MemoryRouter>);

describe('LandingPage guided tour', () => {
  beforeEach(() => vi.clearAllMocks());

  it('auto-starts the home tour on first visit once roles render', async () => {
    localStorage.clear();
    renderPage();
    await waitFor(() => expect(startTour).toHaveBeenCalledWith('home'));
    expect(document.querySelector('[data-tour="role-checkpoint"]')).not.toBeNull();
    expect(startTour).toHaveBeenCalledTimes(1);
  });

  it('does not auto-start when already seen', async () => {
    renderPage(); // test/setup.js marks the home tour seen
    await screen.findByText('Checkpoint');
    expect(startTour).not.toHaveBeenCalled();
  });

  it('Take the tour closes Help then starts the home tour', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Checkpoint');
    await user.click(screen.getByRole('button', { name: 'Help' }));
    await user.click(await screen.findByRole('button', { name: /take the tour/i }));
    await waitFor(() => expect(startTour).toHaveBeenCalledWith('home'));
    expect(screen.queryByText('Race Tracker Pro — Help')).toBeNull();
  });
});
