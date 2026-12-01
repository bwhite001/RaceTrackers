/**
 * CheckpointView guided tour: Tour button and anchors.
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

// ─── Store / dependency mocks ───────────────────────────────────────────────

vi.mock('shared/store/navigationStore', () => ({
  default: vi.fn(() => ({
    startOperation: vi.fn(),
    endOperation: vi.fn(),
    canNavigateTo: vi.fn(() => true),
  })),
  MODULE_TYPES: { CHECKPOINT: 'checkpoint' },
}));

vi.mock('modules/checkpoint-operations/store/checkpointStore', () => ({
  default: vi.fn(() => ({
    runners: [],
    loading: false,
    error: null,
    initializeCheckpoint: vi.fn(),
    loadCheckpointData: vi.fn(() => Promise.resolve([])),
    pendingCallInCount: vi.fn(() => 0),
  })),
  checkpointStore: { getState: vi.fn(() => ({ runners: [], currentRace: { id: 'race-1', name: 'Test Race' } })) },
}));

vi.mock('shared/store/settingsStore', () => ({
  default: vi.fn(() => ({ updateSetting: vi.fn() })),
}));

vi.mock('modules/race-maintenance/store/raceMaintenanceStore', () => ({
  default: vi.fn(() => ({
    currentRace: { id: 'race-1', name: 'Test Race' },
    loadCurrentRace: vi.fn(),
  })),
  raceMaintenanceStore: {
    getState: vi.fn(() => ({ currentRace: { id: 'race-1', name: 'Test Race' } })),
  },
}));

vi.mock('components/Checkpoint/RunnerGrid', () => ({
  default: () => <div data-testid="runner-grid">RunnerGrid</div>,
}));

vi.mock('components/Checkpoint/CalloutSheet', () => ({
  default: () => <div data-testid="callout-sheet">CalloutSheet</div>,
}));

vi.mock('components/Checkpoint/CheckpointOverview', () => ({
  default: () => <div data-testid="runner-overview">CheckpointOverview</div>,
}));

vi.mock('modules/checkpoint-operations/components/ReadOutView', () => ({
  default: () => <div data-testid="readout-view">ReadOutView</div>,
}));

vi.mock('components/Layout/LoadingSpinner', () => ({
  default: () => <div>Loading…</div>,
}));

vi.mock('components/Layout/ErrorMessage', () => ({
  default: ({ message }) => <div>{message}</div>,
}));

vi.mock('shared/components/ExitOperationModal', () => ({
  withOperationExit: (Component) => (props) =>
    <Component {...props} onExitAttempt={vi.fn()} setHasUnsavedChanges={vi.fn()} />,
}));

vi.mock('store/useRaceStore', () => ({
  useRaceStore: vi.fn(() => ({
    loadRace: vi.fn(),
    loadCheckpointRunners: vi.fn(),
  })),
}));

vi.mock('modules/checkpoint-operations/components/RadioOperatorView', () => ({
  default: () => <div data-testid="radio-operator-view">RadioOperatorView</div>,
}));

vi.mock('modules/checkpoint-operations/components/transfer/BatchShareModal', () => ({
  default: ({ isOpen }) => isOpen ? <div data-testid="batch-share-modal">BatchShareModal</div> : null,
}));

vi.mock('modules/checkpoint-operations/services/TransferService', () => ({
  default: {
    getLastShareTimestamp: vi.fn(() => Promise.resolve(null)),
    buildPayload: vi.fn(() => Promise.resolve({ count: 0 })),
  },
}));

// ─── Render helper ────────────────────────────────────────────────────────────

import TransferService from 'modules/checkpoint-operations/services/TransferService';

// Import AFTER mocks
vi.mock('shared/tours/startTour', () => ({ startTour: vi.fn(() => true) }));
import { startTour } from 'shared/tours/startTour';
import CheckpointView from 'views/CheckpointView.jsx';

function renderCheckpointView(checkpointId = '1') {
  return render(
    <MemoryRouter initialEntries={[`/checkpoint/${checkpointId}`]}>
      <Routes>
        <Route path="/checkpoint/:checkpointId" element={<CheckpointView />} />
      </Routes>
    </MemoryRouter>
  );
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('CheckpointView guided tour', () => {
  beforeEach(() => vi.clearAllMocks());

  it('Tour button starts the checkpoint tour', () => {
    const { container } = renderCheckpointView();
    fireEvent.click(screen.getByRole('button', { name: 'Tour' }));
    expect(startTour).toHaveBeenCalledWith('checkpoint');
    expect(container.querySelector('[data-tour="cp-grid"]')).not.toBeNull();
    expect(container.querySelector('[data-tour="cp-stats"]')).not.toBeNull();
  });

  it('does not start a tour by itself', () => {
    renderCheckpointView();
    expect(startTour).not.toHaveBeenCalled();
  });

  it('runner grid anchor is absent off the Mark off tab', () => {
    const { container } = renderCheckpointView();
    fireEvent.click(screen.getByRole('button', { name: /callout/i }));
    expect(container.querySelector('[data-tour="cp-grid"]')).toBeNull();
  });
});
