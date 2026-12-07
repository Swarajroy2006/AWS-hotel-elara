import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import OtpCodeInput from './OtpCodeInput.jsx';

function ControlledOtp({ initialValue = '' }) {
  const [code, setCode] = useState(initialValue);
  return (
    <div>
      <label htmlFor="otp-test">Verification code</label>
      <OtpCodeInput id="otp-test" value={code} onChange={setCode} />
      <output data-testid="otp-value">{code}</output>
    </div>
  );
}

describe('OtpCodeInput', () => {
  it('renders 6 digit boxes and auto-advances focus on numeric typing', async () => {
    const user = userEvent.setup();
    render(<ControlledOtp />);

    const box1 = screen.getByLabelText('Verification code');
    const box2 = screen.getByLabelText('Digit 2 of 6');
    const box6 = screen.getByLabelText('Digit 6 of 6');

    await user.type(box1, '569919');

    expect(screen.getByTestId('otp-value')).toHaveTextContent('569919');
    expect(box1).toHaveValue('5');
    expect(box2).toHaveValue('6');
    expect(box6).toHaveValue('9');
    expect(box6).toHaveFocus();
  });

  it('supports ArrowLeft, ArrowRight, Home, End, Backspace, and numeric overwrite', async () => {
    const user = userEvent.setup();
    render(<ControlledOtp initialValue="123456" />);

    const box1 = screen.getByLabelText('Verification code');
    const box2 = screen.getByLabelText('Digit 2 of 6');
    const box5 = screen.getByLabelText('Digit 5 of 6');
    const box6 = screen.getByLabelText('Digit 6 of 6');

    box6.focus();
    await user.keyboard('{ArrowLeft}');
    expect(box5).toHaveFocus();

    await user.keyboard('{Home}');
    expect(box1).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(box2).toHaveFocus();

    // Overwrite digit 2 directly without needing Backspace first
    await user.keyboard('9');
    expect(screen.getByTestId('otp-value')).toHaveTextContent('193456');

    await user.keyboard('{End}{Backspace}');
    expect(screen.getByTestId('otp-value')).toHaveTextContent('19345');

    // Backspace on empty box 6 clears box 5 and moves focus back
    await user.keyboard('{Backspace}');
    expect(box5).toHaveFocus();
    expect(screen.getByTestId('otp-value')).toHaveTextContent('1934');
  });

  it('supports pasting a 6-digit code and strips non-numeric characters', () => {
    render(<ControlledOtp />);
    const box1 = screen.getByLabelText('Verification code');
    const box6 = screen.getByLabelText('Digit 6 of 6');

    fireEvent.paste(box1, {
      clipboardData: {
        getData: () => 'OTP: 569-919',
      },
    });

    expect(screen.getByTestId('otp-value')).toHaveTextContent('569919');
    expect(box6).toHaveFocus();
  });
});
