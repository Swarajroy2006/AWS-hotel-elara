import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';

export function SortOrderEditor({ items, busy, onReorder }) {
  if (!items || items.length < 2) return null;

  const moveItem = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const reordered = [...items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const payload = reordered.map((item, idx) => ({
      id: item.id,
      sortOrder: (idx + 1) * 10,
      expectedVersion: item.version,
    }));
    await onReorder(payload);
  };

  return (
    <div className="rounded-sm border elara-hairline bg-white p-4">
      <h3 className="font-ui text-xs font-medium uppercase tracking-[0.14em] text-elara-muted">
        Display Order
      </h3>
      <ul className="mt-3 divide-y divide-stone-100">
        {items.map((item, index) => (
          <li key={item.id} className="flex items-center justify-between py-2 text-sm">
            <span className="truncate font-medium text-elara-dark">
              {index + 1}. {item.name || item.title || item.restaurantName || item.guestName || item.id}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={busy || index === 0}
                aria-label={`Move ${item.name || item.title || item.id} up`}
                onClick={() => moveItem(index, -1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border elara-hairline text-elara-charcoal hover:bg-elara-cream disabled:opacity-40"
              >
                <ArrowUpIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy || index === items.length - 1}
                aria-label={`Move ${item.name || item.title || item.id} down`}
                onClick={() => moveItem(index, 1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm border elara-hairline text-elara-charcoal hover:bg-elara-cream disabled:opacity-40"
              >
                <ArrowDownIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default SortOrderEditor;
