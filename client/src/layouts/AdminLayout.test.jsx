import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import AdminLayout from './AdminLayout.jsx';
import { renderWithProviders } from '../test/test-utils.jsx';

describe('AdminLayout mobile navigation', () => {
  it('opens the admin drawer and exposes a compact exit action', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <AdminLayout>
        <p>Admin content</p>
      </AdminLayout>,
      { route: '/admin/dashboard' }
    );

    const menuButton = screen.getByRole('button', { name: 'Open admin sidebar' });
    expect(screen.getByRole('link', { name: 'Exit console' })).toBeInTheDocument();

    await user.click(menuButton);
    const drawer = screen.getByRole('dialog', { name: 'Admin navigation drawer' });
    expect(
      within(within(drawer).getByRole('navigation', { name: 'Admin navigation' }))
        .getByRole('link', { name: 'Overview' })
    ).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(drawer).not.toBeInTheDocument());
    expect(menuButton).toHaveFocus();
  });
});
