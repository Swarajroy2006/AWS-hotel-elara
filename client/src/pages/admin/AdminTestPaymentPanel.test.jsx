import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AdminTestPaymentPanel from './AdminTestPaymentPanel.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

describe('AdminTestPaymentPanel', () => {
  it('shows readiness without offering a payment or booking action', () => {
    renderWithProviders(
      <AdminTestPaymentPanel
        paymentMode="test"
        paymentConfigured
        onRefresh={vi.fn()}
        refreshing={false}
      />
    );

    expect(screen.getByText('Test checkout credentials are ready')).toBeInTheDocument();
    expect(screen.getByText('Test key and API secret are present')).toBeInTheDocument();
    expect(screen.getByText(/does not create a payment order, booking, or room hold/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh status/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay|checkout|create booking/i })).not.toBeInTheDocument();
  });

  it('reports incomplete setup and refreshes the readiness status on request', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    renderWithProviders(
      <AdminTestPaymentPanel
        paymentMode="test"
        paymentConfigured={false}
        onRefresh={onRefresh}
        refreshing={false}
      />
    );

    expect(screen.getByText('Test checkout setup is incomplete')).toBeInTheDocument();
    expect(screen.getByText('Test key or API secret is missing')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /refresh status/i }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });
});
