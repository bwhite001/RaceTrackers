import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';

vi.mock('../../../src/shared/tours/startTour', () => ({ stopTour: vi.fn() }));
import { stopTour } from '../../../src/shared/tours/startTour';
import TourGate from '../../../src/shared/tours/TourGate';

describe('TourGate', () => {
  it('ends a running tour when the route changes', () => {
    const { getByText } = render(
      <MemoryRouter initialEntries={['/']}>
        <TourGate />
        <Routes>
          <Route path="/" element={<Link to="/base-station/dashboard">Live Dashboard</Link>} />
          <Route path="/base-station/dashboard" element={<div>Dashboard</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(stopTour).not.toHaveBeenCalled();
    fireEvent.click(getByText('Live Dashboard'));
    expect(getByText('Dashboard')).toBeTruthy();
    expect(stopTour).toHaveBeenCalledTimes(1);
  });
});
