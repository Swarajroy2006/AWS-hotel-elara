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
        message: 'What date would you like to check in? (DD/MM/YYYY)',
        intent: 'RoomAvailabilityIntent',
        dateSlot: 'CheckInDate',
      })
      .mockResolvedValueOnce({
        message: 'What date would you like to check out? (DD/MM/YYYY)',
        intent: 'RoomAvailabilityIntent',
        dateSlot: 'CheckOutDate',
      });

    renderWithProviders(<ElarynChatWidget />);
    await user.click(screen.getByRole('button', { name: 'Chat with Elaryn 2.0' }));
    await user.click(screen.getByRole('button', { name: 'Check room availability' }));

    const checkInInput = await screen.findByLabelText('Choose your check-in date');
    expect(checkInInput).toHaveAttribute('type', 'text');
    fireEvent.change(checkInInput, { target: { value: '10/01/2099' } });
    await user.click(screen.getByRole('button', { name: 'Send date' }));

    await waitFor(() => {
      expect(sendElarynMessage).toHaveBeenLastCalledWith({
        sessionId: expect.any(String),
        message: '2099-01-10',
      });
    });

    expect(screen.getByTestId('elaryn-CheckOutDate-calendar')).toHaveAttribute('min', '2099-01-11');
  });

  it('preserves the selected check-in when Lex rejects a typed checkout date', async () => {
    const user = userEvent.setup();
    sendElarynMessage
      .mockResolvedValueOnce({
        message: 'What date would you like to check in? (DD/MM/YYYY)',
        intent: 'RoomAvailabilityIntent',
        dateSlot: 'CheckInDate',
      })
      .mockResolvedValueOnce({
        message: 'What date would you like to check out? (DD/MM/YYYY)',
        intent: 'RoomAvailabilityIntent',
        dateSlot: 'CheckOutDate',
      })
      .mockResolvedValueOnce({
        message: 'Check-out must be later than check-in.',
        intent: 'RoomAvailabilityIntent',
        dateSlot: 'CheckOutDate',
      });

    renderWithProviders(<ElarynChatWidget />);
    await user.click(screen.getByRole('button', { name: 'Chat with Elaryn 2.0' }));
    await user.click(screen.getByRole('button', { name: 'Check room availability' }));

    const checkInInput = await screen.findByLabelText('Choose your check-in date');
    fireEvent.change(checkInInput, { target: { value: '10/01/2099' } });
    await user.click(screen.getByRole('button', { name: 'Send date' }));

    await waitFor(() => {
      expect(sendElarynMessage).toHaveBeenLastCalledWith({
        sessionId: expect.any(String),
        message: '2099-01-10',
      });
    });

    const messageInput = screen.getByPlaceholderText('Ask about rooms or your stay…');
    await user.type(messageInput, '09/01/2099');
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(sendElarynMessage).toHaveBeenLastCalledWith({
        sessionId: expect.any(String),
        message: '09/01/2099',
      });
    });

    expect(await screen.findByLabelText('Choose your check-out date')).toHaveValue('');
    expect(screen.getByTestId('elaryn-CheckOutDate-calendar')).toHaveAttribute('min', '2099-01-11');
  });

});
