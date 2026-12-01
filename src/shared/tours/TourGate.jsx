import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { stopTour } from './startTour';

/** Ends a running tour whenever the route changes; a leftover tour would keep base's keyboard paused. */
const TourGate = () => {
  const { pathname } = useLocation();
  useEffect(() => stopTour, [pathname]);
  return null;
};

export default TourGate;
