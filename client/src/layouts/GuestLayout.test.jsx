import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import GuestLayout from './GuestLayout.jsx';
import { renderWithProviders } from '../test/test-utils.jsx';

describe('GuestLayout mobile navigation', () => {
  it('opens the account drawer and restores focus after Escape', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <GuestLayout>
        <p>Account content</p>
      </GuestLayout>,
      { route: '/account' }
    );

    const menuButton = screen.getByRole('button', { name: 'Open guest navigation menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(menuButton);

    const drawer = screen.getByRole('dialog', { name: 'Guest account navigation menu' });
    const mobileNavigation = within(drawer).getByRole('navigation', {
      name: 'Mobile guest account navigation',
    });
    expect(within(mobileNavigation).getByRole('link', { name: 'Profile' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(mobileNavigation).getByRole('link', { name: 'Bookings' })).toHaveAttribute(
      'href',
      '/account?view=bookings'
    );
    expect(within(drawer).getByRole('link', { name: 'Hotel site' })).toHaveAttribute('href', '/');
    expect(within(drawer).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(drawer).toHaveAttribute('aria-hidden', 'true'));
    expect(menuButton).toHaveFocus();
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes the drawer after choosing Bookings', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <GuestLayout>
        <p>Account content</p>
      </GuestLayout>,
      { route: '/account' }
    );

    await user.click(screen.getByRole('button', { name: 'Open guest navigation menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Guest account navigation menu' });
    await user.click(within(drawer).getByRole('link', { name: 'Bookings' }));

    await waitFor(() => expect(drawer).toHaveAttribute('aria-hidden', 'true'));
    expect(
      within(screen.getByRole('navigation', { name: 'Guest account navigation' }))
        .getByRole('link', { name: 'Bookings' })
    ).toHaveAttribute('aria-current', 'page');
  });
});
