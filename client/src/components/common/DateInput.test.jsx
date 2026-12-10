import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DateInput from './DateInput.jsx';

describe('DateInput DD/MM/YYYY display and ISO contract', () => {
  it('formats an ISO value for display and emits ISO when the day-first value is edited', () => {
    const onChange = vi.fn();
    render(<DateInput id="check-in" value="2026-12-10" onChange={onChange} />);

    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('10/12/2026');
    fireEvent.change(input, { target: { value: '05/01/2027' } });
    expect(onChange).toHaveBeenLastCalledWith('2027-01-05');
    expect(input).toHaveValue('05/01/2027');
  });

  it('preserves the selected ISO value when an impossible date is entered', () => {
    const onChange = vi.fn();
    render(<DateInput id="check-in" value="2026-12-10" onChange={onChange} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '31/02/2026' } });

    expect(onChange).not.toHaveBeenCalled();
    expect(input).toHaveValue('31/02/2026');
    expect(screen.getByTestId('check-in-calendar')).toHaveValue('2026-12-10');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid date in DD/MM/YYYY format.');
  });

  it('keeps the calendar selection in ISO while presenting the selected day as DD/MM/YYYY', () => {
    const onChange = vi.fn();
    render(<DateInput id="check-in" onChange={onChange} />);
    fireEvent.change(screen.getByTestId('check-in-calendar'), { target: { value: '2026-12-25' } });

    expect(onChange).toHaveBeenLastCalledWith('2026-12-25');
    expect(screen.getByRole('textbox')).toHaveValue('25/12/2026');
  });
});
