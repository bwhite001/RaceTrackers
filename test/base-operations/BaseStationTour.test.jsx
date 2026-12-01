import React from 'react';
import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BaseStationView from '../../src/modules/base-operations/views/BaseStationView';
import useBaseOperationsStore from '../../src/modules/base-operations/store/baseOperationsStore';
import useNavigationStore from '../../src/shared/store/navigationStore';
import useSettingsStore from '../../src/shared/store/settingsStore';


// Mock the stores
vi.mock('../../src/modules/base-operations/store/baseOperationsStore');
vi.mock('../../src/shared/store/navigationStore');
vi.mock('../../src/shared/store/settingsStore');
vi.mock('../../src/store/useRaceStore', () => ({
  useRaceStore: vi.fn(() => ({ selectedRaceForMode: 'test-race-1', checkpoints: [], loadRace: vi.fn().mockResolvedValue(undefined) })),
}));

// Shared component mocks
vi.mock('../../src/shared/components/ExitOperationModal', () => ({
  withOperationExit: (Component) => (props) =>
    <Component {...props} onExitAttempt={vi.fn()} setHasUnsavedChanges={vi.fn()} />,
}));
vi.mock('../../src/shared/components/PageHeader', () => ({
  default: ({ title, onSettings, onHelp }) => (
    <header>
      <span>{title}</span>
      <button onClick={onSettings}>Settings</button>
      <button onClick={onHelp}>Help</button>
    </header>
  ),
}));
vi.mock('../../src/shared/components/HotkeysProvider', () => ({
  default: ({ children }) => <div>{children}</div>,
  useHotkeys: vi.fn(),
}));

// Layout component mocks
vi.mock('../../src/components/Layout/LoadingSpinner', () => ({ default: () => <div>Loading…</div> }));
vi.mock('../../src/components/Layout/ErrorMessage', () => ({ default: ({ message }) => <div>{message}</div> }));
vi.mock('../../src/components/Layout/StatusStrip', () => ({ default: () => null }));
vi.mock('../../src/components/Settings/SettingsModal', () => ({ default: () => null }));

// Module component mocks (not primary subjects)
vi.mock('../../src/modules/base-operations/components/HelpDialog', () => ({ default: () => null }));
vi.mock('../../src/modules/base-operations/components/HeadsUpGrid', () => ({ default: () => null }));
vi.mock('../../src/modules/base-operations/components/Leaderboard', () => ({ default: () => null }));
vi.mock('../../src/modules/base-operations/components/CheckpointImportPanel', () => ({ default: () => null }));
vi.mock('../../src/modules/base-operations/components/CheckpointGroupingView', () => ({ default: () => null }));

// Mock the components

vi.mock('../../src/modules/base-operations/components/BatchEntryLayout', () => ({
  default: () => <div data-testid="batch-entry">Batch Entry</div>
}));

// VK4WIP redesign: Receive replaces the Data Entry tab (spec §4.9)
vi.mock('../../src/modules/base-operations/components/BaseReceive', () => ({
  default: () => <div data-testid="data-entry">Receive</div>
}));

vi.mock('../../src/modules/base-operations/components/RaceOverview', () => ({
  default: () => <div data-testid="old-race-overview">Race Overview</div>
}));

// VK4WIP redesign: the Overview tab is BaseOverview (spec §4.10)
vi.mock('../../src/modules/base-operations/components/BaseOverview', () => ({
  default: () => <div data-testid="race-overview">Race Overview</div>
}));

vi.mock('../../src/modules/base-operations/components/ReportsPanel', () => ({
  default: () => <div data-testid="reports-panel">Reports Panel</div>
}));

vi.mock('../../src/modules/base-operations/components/WithdrawalDialog', () => ({
  default: ({ isOpen, type }) => isOpen ? <div data-testid="withdrawal-dialog">Withdrawal Dialog ({type})</div> : null
}));

// Mock ImportExportModal used by Header
vi.mock('../../src/components/ImportExport/ImportExportModal', () => ({
  default: () => null
}));


describe('BaseStationView guided tour', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useBaseOperationsStore.mockImplementation(() => ({
      currentRaceId: 'test-race-1',
      currentRace: { id: 'test-race-1', name: 'Test Race' },
      loading: false, error: null, runners: [],
      initialize: vi.fn().mockResolvedValue(undefined),
      refreshData: vi.fn().mockResolvedValue(undefined),
      reset: vi.fn(),
    }));
    useNavigationStore.mockImplementation(() => ({ currentModule: 'base_station' }));
    useSettingsStore.mockImplementation(() => ({ darkMode: false }));
  });

  const renderView = () => render(<MemoryRouter><BaseStationView /></MemoryRouter>);

  test('WICEN2 keys do nothing while a tour is active', async () => {
    renderView();
    document.body.classList.add('driver-active');
    fireEvent.keyDown(document, { key: '?' });
    expect(screen.queryByText('Keyboard shortcuts')).toBeNull();

    document.body.classList.remove('driver-active');
    fireEvent.keyDown(document, { key: '?' });
    expect(await screen.findByText('Keyboard shortcuts')).toBeInTheDocument();
  });

  test('Receive panel carries the tour anchor', () => {
    renderView();
    expect(document.querySelector('[data-tour="base-receive"]')).not.toBeNull();
    expect(document.querySelector('[aria-label="Base station tabs"]')).not.toBeNull();
  });
});
