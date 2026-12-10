import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/test-utils.jsx';
import ElarynChatWidget from './ElarynChatWidget.jsx';
import { sendElarynMessage } from '../../services/chatbot/chatbotService.js';

vi.mock('../../services/chatbot/chatbotService.js', () => ({
  sendElarynMessage: vi.fn(),
}));

describe('ElarynChatWidget date picker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lets guests choose a check-in date and uses it as the checkout minimum', async () => {
    const user = userEvent.setup();
    sendElarynMessage
      .mockResolvedValueOnce({
        message: 'What date would you like to check in?',
        dateSlot: 'CheckInDate',
      })
      .mockResolvedValueOnce({
        message: 'What date would you like to check out?',
        dateSlot: 'CheckOutDate',
      });

    renderWithProviders(<ElarynChatWidget />);
    await user.click(screen.getByRole('button', { name: 'Chat with Elaryn 2.0' }));
    await user.click(screen.getByRole('button', { name: 'Check room availability' }));

    const checkInInput = await screen.findByLabelText('Choose your check-in date');
    expect(checkInInput).toHaveAttribute('type', 'date');
    fireEvent.change(checkInInput, { target: { value: '2099-01-10' } });
    await user.click(screen.getByRole('button', { name: 'Send date' }));

    await waitFor(() => {
      expect(sendElarynMessage).toHaveBeenLastCalledWith({
        sessionId: expect.any(String),
        message: '2099-01-10',
      });
    });

    expect(await screen.findByLabelText('Choose your check-out date')).toHaveAttribute('min', '2099-01-11');
  });
});