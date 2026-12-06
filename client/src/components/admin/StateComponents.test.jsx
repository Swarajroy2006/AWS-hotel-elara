import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EmptyState from './EmptyState.jsx';
import ErrorState from './ErrorState.jsx';

describe('EmptyState and ErrorState', () => {
  it('renders EmptyState with status role and actionable next step', () => {
    render(
      <EmptyState
        title="No suites match"
        message="Adjust your filters to see available rooms."
        action={<button type="button">Reset filters</button>}
      />
    );
    expect(screen.getByRole('status')).toHaveTextContent(/no suites match/i);
    expect(screen.getByRole('button', { name: /reset filters/i })).toBeInTheDocument();
  });

  it('renders ErrorState with alert role and keyboard-accessible retry button', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <ErrorState
        title="Request failed"
        message="Could not load rooms. Check your connection and try again."
        onRetry={onRetry}
      />
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/could not load rooms/i);
    const retryBtn = screen.getByRole('button', { name: /try again/i });
    retryBtn.focus();
    await user.keyboard('{Enter}');
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
