import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BookingSearchProvider } from '../context/BookingSearchContext.jsx';
import { AuthContext } from '../context/AuthContext.jsx';

export function renderWithProviders(ui, {
  route = '/',
  auth = {},
  booking = false,
} = {}) {
  const authValue = {
    user: null,
    loading: false,
    isAdmin: false,
    authError: null,
    signIn: async () => {},
    refreshUser: async () => {},
    ...auth,
  };
  let content = <AuthContext.Provider value={authValue}>{ui}</AuthContext.Provider>;
  if (booking) content = <BookingSearchProvider>{content}</BookingSearchProvider>;
  return render(
    <MemoryRouter
      initialEntries={[route]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      {content}
    </MemoryRouter>
  );
}
