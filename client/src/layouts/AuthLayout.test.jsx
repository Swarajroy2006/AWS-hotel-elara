import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AuthLayout from './AuthLayout.jsx';
import { renderWithProviders } from '../test/test-utils.jsx';

describe('AuthLayout', () => {
  it.each(['/login', '/register'])('shows the public navigation on %s', (route) => {
    renderWithProviders(
      <AuthLayout>
        <div>Authentication form</div>
      </AuthLayout>,
      { route }
    );

    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Admin Login' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toBeInTheDocument();
  });
});
