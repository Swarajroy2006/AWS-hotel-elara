import { useEffect } from 'react';

export function UnsavedChangesGuard({ dirty }) {
  useEffect(() => {
    if (!dirty) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty]);

  if (!dirty) return null;
  return (
    <p
      role="status"
      className="rounded-sm border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900"
    >
      You have unsaved changes. Save or discard them before leaving this editor.
    </p>
  );
}

export default UnsavedChangesGuard;
