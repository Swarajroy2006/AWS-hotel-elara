import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import AdminTestPaymentPanel from './AdminTestPaymentPanel.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

describe('AdminTestPaymentPanel', () => {
  it('explains that payment outcomes are simulated without offering a payment action', () => {
    renderWithProviders(
      <AdminTestPaymentPanel
        onRefresh={vi.fn()}
        refreshing={false}
      />
    );

    expect(screen.getByText('Payment simulation is active')).toBeInTheDocument();
    expect(screen.getByText('None')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText(/does not collect money/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /refresh status/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pay|checkout|create booking/i })).not.toBeInTheDocument();
  });

  it('refreshes the demo status on request', async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    renderWithProviders(
      <AdminTestPaymentPanel
        onRefresh={onRefresh}
        refreshing={false}
      />
    );

    expect(screen.getByText('Payment simulation is active')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /refresh status/i }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });
});
