import { useState } from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ConfirmActionDialog from '../admin/ConfirmActionDialog.jsx';
import LightboxModal from './LightboxModal.jsx';

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open confirm
      </button>
      <ConfirmActionDialog
        open={open}
        title="Confirm stay change"
        description="This action updates your booking."
        confirmLabel="Apply"
        cancelLabel="Dismiss"
        onCancel={() => setOpen(false)}
        onConfirm={() => setOpen(false)}
      />
    </div>
  );
}

describe('Accessible dialogs', () => {
  it('sets role, accessible name, traps focus, locks body scroll, and restores focus on Escape', async () => {
    const user = userEvent.setup();
    document.body.style.overflow = 'auto';

    renderWithProvidersForDialog(<DialogHarness />);
    const trigger = screen.getByRole('button', { name: /open confirm/i });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: /confirm stay change/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-describedby');
    expect(document.body.style.overflow).toBe('hidden');

    const dismissBtn = screen.getByRole('button', { name: /dismiss/i });
    const applyBtn = screen.getByRole('button', { name: /apply/i });
    await waitFor(() => expect(dismissBtn).toHaveFocus());

    await user.tab();
    expect(applyBtn).toHaveFocus();

    await user.tab();
    expect(dismissBtn).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('auto');
    expect(trigger).toHaveFocus();
  });

  it('supports keyboard navigation and Escape in LightboxModal', async () => {
    const user = userEvent.setup();
    const onSelectIndex = vi.fn();
    const onClose = vi.fn();
    const images = [
      { image: '/images/room-elara-suite.jpg', title: 'Elara Suite', category: 'View 1 of 2' },
      { image: '/images/room-elara-suite-2.jpg', title: 'Elara Bath', category: 'View 2 of 2' },
    ];

    renderWithProvidersForDialog(
      <LightboxModal
        images={images}
        activeIndex={0}
        onClose={onClose}
        onSelectIndex={onSelectIndex}
      />
    );

    const dialog = screen.getByRole('dialog', { name: /elara suite/i });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /close image viewer/i })).toHaveFocus()
    );

    await user.keyboard('{ArrowRight}');
    expect(onSelectIndex).toHaveBeenCalledWith(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

import { render } from '@testing-library/react';
function renderWithProvidersForDialog(ui) {
  return render(ui);
}
