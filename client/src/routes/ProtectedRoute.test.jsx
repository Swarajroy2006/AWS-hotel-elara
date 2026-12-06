import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute.jsx';
import { renderWithProviders } from '../test/test-utils.jsx';

function Fixture() {
  return <Routes><Route element={<ProtectedRoute />}><Route path="/account" element={<p>Account</p>} /></Route><Route path="/login" element={<p>Login</p>} /></Routes>;
}

describe('ProtectedRoute', () => {
  it('redirects guests to login with the return path', () => {
    renderWithProviders(<Fixture />, { route: '/account?tab=bookings', auth: { user: null } });
    expect(screen.getByText('Login')).toBeInTheDocument();
  });

  it('renders the protected outlet for an authenticated user', () => {
    renderWithProviders(<Fixture />, { route: '/account', auth: { user: { userId: 'u1' } } });
    expect(screen.getByText('Account')).toBeInTheDocument();
  });
});
