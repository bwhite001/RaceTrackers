import React from 'react';
import { describe, test, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('../../src/shared/tours/startTour', () => ({ startTour: vi.fn(() => true) }));
vi.mock('../../src/shared/components/HotkeysProvider', () => ({ useHotkeys: vi.fn(() => ({ hotkeys: {} })) }));

import { startTour } from '../../src/shared/tours/startTour';
import HelpDialog from '../../src/modules/base-operations/components/HelpDialog';

describe('HelpDialog guided tour', () => {
  test('HelpDialog Take the tour closes the dialog and starts the base tour', async () => {
    const onClose = vi.fn();
    render(<HelpDialog isOpen onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /take the tour/i }));
    expect(onClose).toHaveBeenCalled();
    await waitFor(() => expect(startTour).toHaveBeenCalledWith('baseStation'));
  });
});
