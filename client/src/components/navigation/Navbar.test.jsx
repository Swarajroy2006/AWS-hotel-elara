import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Navbar from './Navbar.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

describe('Navbar mobile accessibility', () => {
  it('opens the drawer with keyboard, traps Tab within the drawer, and closes on Escape', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Navbar />);
    const menu = screen.getByRole('button', { name: /open navigation menu/i });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveAttribute('aria-controls', 'mobile-navigation-drawer');

    menu.focus();
    await user.keyboard('{Enter}');

    const drawer = screen.getByRole('dialog', { name: /mobile navigation/i });
    expect(drawer).toHaveAttribute('aria-hidden', 'false');
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    const closeBtn = within(drawer).getByRole('button', { name: /close navigation menu/i });
    expect(closeBtn).toHaveFocus();

    const focusables = drawer.querySelectorAll('a[href], button:not(:disabled)');
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    await user.tab();
    expect(first).toHaveFocus();

    first.focus();
    await user.tab({ shift: true });
    expect(last).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });
});
