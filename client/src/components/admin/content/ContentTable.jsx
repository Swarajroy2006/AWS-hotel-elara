import { PencilSimpleIcon } from '@phosphor-icons/react';
import ContentStatusBadge from './ContentStatusBadge.jsx';
import PublishButton from './PublishButton.jsx';
import ArchiveButton from './ArchiveButton.jsx';
import { formatDateTimeDDMMYYYY } from '../../../utils/formatters.js';

export function ContentTable({
  items = [],
  busyId = null,
  onEdit,
  onPublish,
  onUnpublish,
  onArchive,
  onRestore,
}) {
  if (!items.length) {
    return (
      <div className="rounded-xl border elara-hairline bg-white p-8 text-center text-sm text-elara-muted shadow-card">
        No editorial items match the current filter.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border elara-hairline bg-white shadow-card">
      <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
        <thead className="bg-elara-ivory font-ui text-xs font-medium text-elara-muted">
          <tr>
            <th className="px-4 py-3">Title / Name</th>
            <th className="px-4 py-3">Category / Meta</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Order</th>
            <th className="px-4 py-3">Updated</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {items.map((item) => {
            const label =
              item.name ||
              item.title ||
              item.restaurantName ||
              item.guestName ||
              item.hotelName ||
              item.id;
            const meta =
              item.category ||
              item.origin ||
              item.cuisine ||
              item.slug;
            const isBusy = busyId === item.id;
            return (
              <tr key={item.id} className="hover:bg-elara-ivory/40">
                <td className="px-4 py-3 font-medium text-elara-dark">
                  <div>{label}</div>
                  <div className="text-xs font-normal text-elara-muted">{item.slug}</div>
                </td>
                <td className="px-4 py-3 text-elara-muted">{meta}</td>
                <td className="px-4 py-3">
                  <ContentStatusBadge status={item.status} />
                </td>
                <td className="px-4 py-3 tabular-nums text-elara-muted">{item.sortOrder ?? 0}</td>
                <td className="px-4 py-3 text-xs text-elara-muted">
                  <div>{formatDateTimeDDMMYYYY(item.updatedAt)}</div>
                  {item.updatedBy && <div className="truncate max-w-28">{item.updatedBy}</div>}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline bg-white px-3 py-1.5 font-ui text-xs font-medium text-elara-dark transition-colors hover:border-elara-forest/30 hover:bg-elara-ivory"
                    >
                      <PencilSimpleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <PublishButton
                      status={item.status}
                      busy={isBusy}
                      onPublish={() => onPublish(item)}
                      onUnpublish={() => onUnpublish(item)}
                    />
                    <ArchiveButton
                      status={item.status}
                      itemLabel={label}
                      busy={isBusy}
                      onArchive={() => onArchive(item)}
                      onRestore={() => onRestore(item)}
                    />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default ContentTable;
