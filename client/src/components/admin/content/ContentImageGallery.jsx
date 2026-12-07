import { TrashIcon } from '@phosphor-icons/react';
import AssetImage from '../../common/AssetImage.jsx';

export function ContentImageGallery({ assets = [], busy = false, onDeleteAsset }) {
  const validAssets = assets.filter((asset) => asset && asset.assetId);
  if (!validAssets.length) {
    return (
      <p className="text-xs text-elara-muted">
        No image asset attached yet. Save the item first, then upload an image.
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {validAssets.map((asset) => (
        <div
          key={asset.assetId}
          className="flex items-center gap-3 rounded-sm border elara-hairline bg-white p-2.5"
        >
          <div className="h-16 w-24 shrink-0 overflow-hidden rounded-sm bg-elara-cream">
            <AssetImage
              src={asset.url}
              alt={asset.altText || 'Attached editorial asset'}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-elara-dark">
              {asset.label || asset.assetId}
            </p>
            <p className="truncate text-[11px] text-elara-muted">
              {asset.mimeType || 'image'} {asset.size ? `· ${Math.round(asset.size / 1024)} KB` : ''}
            </p>
          </div>
          {onDeleteAsset && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onDeleteAsset(asset.assetId)}
              aria-label={`Remove image ${asset.assetId}`}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-red-200 text-red-800 hover:bg-red-50 disabled:opacity-50"
            >
              <TrashIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

export default ContentImageGallery;
