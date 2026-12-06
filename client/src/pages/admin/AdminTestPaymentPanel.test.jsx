import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminTestPaymentPanel from './AdminTestPaymentPanel.jsx';
import { renderWithProviders } from '../../test/test-utils.jsx';

const paymentMocks = vi.hoisted(() => ({
  createOrder: vi.fn(),
  verifyPayment: vi.fn(),
  openCheckout: vi.fn(),
  checkoutHandlers: null,
}));

vi.mock('../../services/api/adminService.js', () => ({
  createAdminTestPaymentOrder: paymentMocks.createOrder,
  verifyAdminTestPayment: paymentMocks.verifyPayment,
}));

vi.mock('../../services/payments/razorpayCheckout.js', () => ({
  openRazorpayCheckout: paymentMocks.openCheckout,
}));

describe('AdminTestPaymentPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    paymentMocks.createOrder.mockResolvedValue({
      keyId: 'rzp_test_public_key',
      orderId: 'order_test_1',
      amount: 450000,
      currency: 'INR',
    });
    paymentMocks.verifyPayment.mockResolvedValue({
      paymentId: 'pay_test_1',
      amount: 450000,
      currency: 'INR',
      status: 'CAPTURED',
    });
    paymentMocks.openCheckout.mockImplementation(async (_checkout, handlers) => {
      paymentMocks.checkoutHandlers = handlers;
    });
  });

  it('creates a Razorpay order and shows only a server-verified payment result', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminTestPaymentPanel />);

    await user.type(screen.getByLabelText('Amount (INR)'), '4500');
    await user.click(screen.getByRole('button', { name: 'Pay' }));
    await waitFor(() => expect(paymentMocks.createOrder).toHaveBeenCalledWith(4500));
    expect(paymentMocks.openCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 'order_test_1' }),
      expect.any(Object)
    );

    await act(async () => {
      await paymentMocks.checkoutHandlers.onSuccess({
        razorpay_order_id: 'order_test_1',
        razorpay_payment_id: 'pay_test_1',
        razorpay_signature: 'a'.repeat(64),
      });
    });

    expect(paymentMocks.verifyPayment).toHaveBeenCalledWith({
      razorpay_order_id: 'order_test_1',
      razorpay_payment_id: 'pay_test_1',
      razorpay_signature: 'a'.repeat(64),
    });
    expect(screen.getByRole('status')).toHaveTextContent('Payment captured · Test Mode');
    expect(screen.getByRole('status')).toHaveTextContent('₹4,500');
    expect(screen.getByRole('status')).toHaveTextContent('Verified by the server with Razorpay');
  });

  it('rejects invalid amounts before contacting Razorpay', () => {
    renderWithProviders(<AdminTestPaymentPanel />);
    const input = screen.getByLabelText('Amount (INR)');
    fireEvent.change(input, { target: { value: '1.5' } });
    fireEvent.submit(input.closest('form'));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a whole amount of at least ₹1.');
    expect(paymentMocks.createOrder).not.toHaveBeenCalled();
  });

  it('shows Razorpay payment failures without claiming a successful payment', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AdminTestPaymentPanel />);

    await user.type(screen.getByLabelText('Amount (INR)'), '4500');
    await user.click(screen.getByRole('button', { name: 'Pay' }));
    await waitFor(() => expect(paymentMocks.openCheckout).toHaveBeenCalled());

    await act(async () => {
      paymentMocks.checkoutHandlers.onFailure({
        error: { description: 'Payment was declined.' },
      });
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Payment was declined.');
    expect(screen.queryByText('Payment captured · Test Mode')).not.toBeInTheDocument();
    expect(paymentMocks.verifyPayment).not.toHaveBeenCalled();
  });
});
