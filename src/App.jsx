import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { MODULE_TYPES } from './shared/store/navigationStore';
import useSettingsStore from './shared/store/settingsStore';
import { useRaceStore } from './store/useRaceStore';
import { initializeSettings } from './utils/settingsDOM';
import ProtectedRoute from './shared/components/ProtectedRoute';
import NetworkStatusIndicator from './shared/components/NetworkStatusIndicator';
import { ToastProvider } from './shared/components/ui/Toast';

// Import module components
import Homepage from './components/Home/Homepage';
import RaceSetup from './components/Setup/RaceSetup';
import RaceManagementView from './views/RaceManagementView';
import CheckpointView from './views/CheckpointView';
import TransferView from './modules/checkpoint-operations/views/TransferView';
import DualCheckpointView from './views/DualCheckpointView';
import BaseStationView from './modules/base-operations/views/BaseStationView';
import RaceOverview from './views/RaceOverview';
import RaceEditView from './modules/race-maintenance/views/RaceEditView';
import LiveDashboardView from './views/LiveDashboardView';
import KeyCheckView from './views/dev/KeyCheckView';
import Footer from './components/Layout/Footer';
import TourGate from './shared/tours/TourGate';

// Screens not yet on the full-bleed VK4WIP shell keep the old padded container
const Padded = ({ children }) => <div className="container mx-auto px-4 py-8">{children}</div>;

// Operational screens (checkpoint, base station) own the whole viewport
const OPERATIONAL = /^\/(checkpoint\/\d+$|base-station\/operations)/;
const FooterGate = () => (OPERATIONAL.test(useLocation().pathname) ? null : <Footer />);

function App() {
  const { initializeSettings: initSettingsStore } = useSettingsStore();
  const { settings } = useRaceStore();

  // Initialize settings on mount
  useEffect(() => {
    // Initialize settings store (if it exists)
    if (initSettingsStore) {
      initSettingsStore();
    }
    
    // Apply settings to DOM
    initializeSettings(settings);
  }, []);

  // Listen for system preference changes
  useEffect(() => {
    const darkModeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const handleDarkModeChange = (e) => {
      // Only apply if user hasn't explicitly set dark mode
      if (!settings.darkMode && e.matches) {
        document.documentElement.classList.add('dark');
      }
    };

    const handleMotionChange = (e) => {
      // Only apply if user hasn't explicitly set reduced motion
      if (!settings.reducedMotion && e.matches) {
        document.documentElement.classList.add('reduce-motion');
      }
    };

    darkModeQuery.addEventListener('change', handleDarkModeChange);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      darkModeQuery.removeEventListener('change', handleDarkModeChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [settings.darkMode, settings.reducedMotion]);

  return (
    <ToastProvider>
      <Router>
        <NetworkStatusIndicator />
        <div className="flex flex-col min-h-screen bg-vk-paper dark:bg-gray-900">
        <main className="flex-grow">
          <Routes>
            {/* Home page - accessible to all */}
            <Route path="/" element={<Homepage />} />
            {/* Hidden: WICEN2 parity key capture check (no module, no data) */}
            <Route path="/dev/keys" element={<KeyCheckView />} />

            {/* Race Management - Dedicated page for managing all races */}
            <Route
              path="/race-management"
              element={
                <ProtectedRoute moduleType={MODULE_TYPES.RACE_MAINTENANCE}>
                  <Padded><RaceManagementView /></Padded>
                </ProtectedRoute>
              }
            />

            {/* Race Maintenance Module */}
            <Route
              path="/race-maintenance/*"
              element={
                <ProtectedRoute moduleType={MODULE_TYPES.RACE_MAINTENANCE}>
                  <Routes>
                    <Route path="setup" element={<RaceSetup />} />
                    <Route path="overview" element={<Padded><RaceOverview /></Padded>} />
                    <Route path="edit" element={<Padded><RaceEditView /></Padded>} />
                    <Route path="*" element={<Navigate to="/race-maintenance/setup" replace />} />
                  </Routes>
                </ProtectedRoute>
              }
            />

            {/* Checkpoint Operations Module */}
            <Route
              path="/checkpoint/*"
              element={
                <ProtectedRoute moduleType={MODULE_TYPES.CHECKPOINT}>
                  <Routes>
                    <Route path="dual/:primaryCpId/:secondaryCpId" element={<Padded><DualCheckpointView /></Padded>} />
                    <Route path=":checkpointId" element={<CheckpointView />} />
                    <Route path=":checkpointId/transfer" element={<Padded><TransferView /></Padded>} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </ProtectedRoute>
              }
            />

            {/* Base Station Operations Module */}
            <Route
              path="/base-station/*"
              element={
                <ProtectedRoute moduleType={MODULE_TYPES.BASE_STATION}>
                  <Routes>
                    <Route path="operations" element={<BaseStationView />} />
                    <Route path="dashboard" element={<Padded><LiveDashboardView /></Padded>} />
                    <Route path="*" element={<Navigate to="/base-station/operations" replace />} />
                  </Routes>
                </ProtectedRoute>
              }
            />

            {/* Catch all - redirect to home */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>

        <FooterGate />
        <TourGate />
      </div>
    </Router>
    </ToastProvider>
  );
}

export default App;
