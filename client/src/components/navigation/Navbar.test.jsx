import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Navbar from './Navbar.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

describe('Navbar mobile accessibility', () => {
  it('opens the drawer, moves focus, and closes on Escape', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Navbar />);
    const menu = screen.getByRole('button', { name: /open navigation menu/i });
    await user.click(menu);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-hidden', 'false');
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: /close navigation menu/i })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });
});
