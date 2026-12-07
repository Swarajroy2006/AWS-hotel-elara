import { useEffect, useState } from 'react';
import { UploadSimpleIcon, XIcon } from '@phosphor-icons/react';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_BYTES = 5 * 1024 * 1024;

export function ContentImageUploader({
  label = 'Upload image',
  field = 'image',
  disabled = false,
  busy = false,
  onUpload,
}) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [altText, setAltText] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleFileChange = (event) => {
    setError('');
    const file = event.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Upload a JPEG, PNG, WebP, or AVIF image.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Image must be 5 MB or smaller.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const clearPending = () => {
    setSelectedFile(null);
    setAltText('');
    setError('');
  };

  const handleUploadClick = async () => {
    if (!selectedFile || !onUpload) return;
    setError('');
    try {
      await onUpload(selectedFile, { altText, field });
      clearPending();
    } catch (uploadError) {
      setError(
        uploadError?.response?.data?.error?.message ||
          uploadError?.message ||
          'Image upload failed.'
      );
    }
  };

  return (
    <div className="space-y-3 rounded-sm border elara-hairline bg-elara-ivory/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-ui text-xs font-medium uppercase tracking-[0.12em] text-elara-dark">
          {label}
        </label>
        <input
          type="file"
          aria-label={label}
          accept={ALLOWED_TYPES.join(',')}
          disabled={disabled || busy}
          onChange={handleFileChange}
          className="text-xs text-elara-muted file:mr-3 file:rounded-sm file:border file:border-elara-forest/30 file:bg-white file:px-3 file:py-1.5 file:font-ui file:text-xs file:uppercase file:tracking-[0.1em] file:text-elara-forest"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-800">
          {error}
        </p>
      )}

      {selectedFile && (
        <div className="flex flex-col gap-3 rounded-sm border elara-hairline bg-white p-3 sm:flex-row sm:items-center">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Pending upload preview"
              className="h-20 w-28 rounded-sm object-cover"
            />
          )}
          <div className="flex-1 space-y-2">
            <p className="text-xs font-medium text-elara-dark">
              {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
            </p>
            <input
              type="text"
              value={altText}
              onChange={(event) => setAltText(event.target.value)}
              placeholder="Alt text (recommended for accessibility)"
              maxLength={240}
              className="w-full rounded-sm border elara-hairline px-2.5 py-1.5 text-xs text-elara-dark focus:border-elara-forest focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleUploadClick}
              className="inline-flex items-center gap-1.5 rounded-sm bg-elara-forest px-3 py-1.5 font-ui text-xs uppercase tracking-[0.1em] text-elara-ivory hover:bg-elara-dark disabled:opacity-50"
            >
              <UploadSimpleIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Uploading…' : 'Upload'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={clearPending}
              aria-label="Remove pending upload"
              className="inline-flex h-8 w-8 items-center justify-center rounded-sm border elara-hairline text-elara-muted hover:bg-elara-cream"
            >
              <XIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ContentImageUploader;
