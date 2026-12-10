import { useEffect, useState } from 'react';
import { EyeIcon, FloppyDiskIcon, XIcon } from '@phosphor-icons/react';
import ContentStatusBadge from './ContentStatusBadge.jsx';
import ContentImageGallery from './ContentImageGallery.jsx';
import ContentImageUploader from './ContentImageUploader.jsx';
import PublishButton from './PublishButton.jsx';
import ArchiveButton from './ArchiveButton.jsx';
import UnsavedChangesGuard from './UnsavedChangesGuard.jsx';
import { formatDateTimeDDMMYYYY } from '../../../utils/formatters.js';

function buildInitialState(contentType, item) {
  if (contentType === 'FACILITY') {
    return {
      slug: item?.slug || '',
      name: item?.name || '',
      category: item?.category || '',
      hours: item?.hours || '',
      summary: item?.summary || '',
      description: item?.description || '',
      highlightsText: Array.isArray(item?.highlights) ? item.highlights.join('\n') : '',
      iconKey: item?.iconKey || 'Sparkles',
      imageAltText: item?.imageAltText || '',
      sortOrder: item?.sortOrder ?? 10,
    };
  }
  if (contentType === 'DINING_OVERVIEW') {
    return {
      slug: item?.slug || 'veranda',
      restaurantName: item?.restaurantName || '',
      cuisine: item?.cuisine || '',
      chefNote: item?.chefNote || '',
      openingHoursText: Array.isArray(item?.openingHours)
        ? item.openingHours.map((slot) => `${slot.service} | ${slot.hours}`).join('\n')
        : 'Morning Table & Espresso | 7:00 AM – 11:00 AM',
      categoriesText: Array.isArray(item?.categories) ? item.categories.join(', ') : 'All, Morning Table, Evening Hearth',
      sortOrder: item?.sortOrder ?? 10,
    };
  }
  if (contentType === 'DINING_ITEM') {
    return {
      slug: item?.slug || '',
      diningId: item?.diningId || 'veranda',
      category: item?.category || '',
      name: item?.name || '',
      description: item?.description || '',
      price: item?.price ?? 0,
      currency: item?.currency || 'INR',
      dietary: item?.dietary || '',
      available: item?.available !== false,
      sortOrder: item?.sortOrder ?? 10,
    };
  }
  if (contentType === 'GALLERY') {
    return {
      slug: item?.slug || '',
      title: item?.title || '',
      caption: item?.caption || '',
      category: item?.category || '',
      altText: item?.altText || '',
      featured: Boolean(item?.featured),
      sortOrder: item?.sortOrder ?? 10,
    };
  }
  if (contentType === 'TESTIMONIAL') {
    return {
      slug: item?.slug || '',
      quote: item?.quote || '',
      guestName: item?.guestName || '',
      origin: item?.origin || '',
      stayNote: item?.stayNote || '',
      rating: item?.rating ?? 5,
      sortOrder: item?.sortOrder ?? 10,
    };
  }
  if (contentType === 'SETTINGS') {
    return {
      slug: item?.slug || 'public',
      hotelName: item?.hotelName || 'Hotel Elara',
      tagline: item?.tagline || '',
      heroSubcopy: item?.heroSubcopy || '',
      phone: item?.contact?.phone || '',
      conciergeEmail: item?.contact?.conciergeEmail || '',
      reservationsEmail: item?.contact?.reservationsEmail || '',
      eventsEmail: item?.contact?.eventsEmail || '',
      street: item?.address?.street || '',
      city: item?.address?.city || '',
      postalCode: item?.address?.postalCode || '',
      region: item?.address?.region || '',
      fullAddress: item?.address?.full || '',
      checkIn: item?.hours?.checkIn || '',
      checkOut: item?.hours?.checkOut || '',
      frontDesk: item?.hours?.frontDesk || '',
      socialsText: Array.isArray(item?.socials)
        ? item.socials.map((s) => `${s.label} | ${s.handle} | ${s.href}`).join('\n')
        : '',
      aboutEyebrow: item?.aboutContent?.eyebrow || '',
      aboutTitle: item?.aboutContent?.title || '',
      aboutDescription: item?.aboutContent?.description || '',
      aboutBody: item?.aboutContent?.body || '',
      footerBlurb: item?.footerContent?.blurb || '',
      footerCopyright: item?.footerContent?.copyright || '',
    };
  }
  return {};
}

function validateFormState(contentType, form) {
  const errors = {};
  if (contentType === 'FACILITY') {
    if (!form.name.trim()) errors.name = 'Name is required.';
    if (!form.category.trim()) errors.category = 'Category is required.';
    if (!form.hours.trim()) errors.hours = 'Hours are required.';
    if (form.summary.trim().length < 10) errors.summary = 'Summary must be at least 10 characters.';
  } else if (contentType === 'DINING_OVERVIEW') {
    if (!form.restaurantName.trim()) errors.restaurantName = 'Restaurant name is required.';
    if (!form.cuisine.trim()) errors.cuisine = 'Cuisine is required.';
    if (form.chefNote.trim().length < 10) errors.chefNote = 'Chef note must be at least 10 characters.';
  } else if (contentType === 'DINING_ITEM') {
    if (!form.name.trim()) errors.name = 'Dish name is required.';
    if (!form.category.trim()) errors.category = 'Category is required.';
    if (form.description.trim().length < 5) errors.description = 'Description must be at least 5 characters.';
    if (Number(form.price) < 0 || Number.isNaN(Number(form.price))) errors.price = 'Price must be 0 or greater.';
    if (form.currency !== 'INR') errors.currency = 'Currency must be INR.';
  } else if (contentType === 'GALLERY') {
    if (!form.title.trim()) errors.title = 'Title is required.';
    if (!form.category.trim()) errors.category = 'Category is required.';
    if (form.altText.trim().length < 2) errors.altText = 'Alt text is required.';
  } else if (contentType === 'TESTIMONIAL') {
    if (form.quote.trim().length < 10) errors.quote = 'Quote must be at least 10 characters.';
    if (!form.guestName.trim()) errors.guestName = 'Guest name is required.';
    if (!form.origin.trim()) errors.origin = 'Origin is required.';
    if (!form.stayNote.trim()) errors.stayNote = 'Stay note is required.';
  } else if (contentType === 'SETTINGS') {
    if (!form.hotelName.trim()) errors.hotelName = 'Hotel name is required.';
    if (!form.tagline.trim()) errors.tagline = 'Tagline is required.';
    if (!form.heroSubcopy.trim()) errors.heroSubcopy = 'Hero subcopy is required.';
    if (!form.phone.trim()) errors.phone = 'Phone is required.';
    if (!form.conciergeEmail.trim()) errors.conciergeEmail = 'Concierge email is required.';
    if (!form.fullAddress.trim()) errors.fullAddress = 'Full address is required.';
  }
  return errors;
}

function toPayload(contentType, form, item) {
  const baseConcurrency = item ? { expectedVersion: item.version } : {};
  const slugPart = form.slug.trim() ? { slug: form.slug.trim() } : {};

  if (contentType === 'FACILITY') {
    return {
      ...baseConcurrency,
      ...slugPart,
      name: form.name.trim(),
      category: form.category.trim(),
      hours: form.hours.trim(),
      summary: form.summary.trim(),
      description: form.description.trim(),
      highlights: form.highlightsText.split('\n').map((s) => s.trim()).filter(Boolean),
      iconKey: form.iconKey.trim() || 'Sparkles',
      imageAltText: form.imageAltText.trim(),
      sortOrder: Number(form.sortOrder) || 0,
    };
  }
  if (contentType === 'DINING_OVERVIEW') {
    const openingHours = form.openingHoursText
      .split('\n')
      .map((line) => line.split('|').map((p) => p.trim()))
      .filter(([service, hours]) => service && hours)
      .map(([service, hours]) => ({ service, hours }));
    const categories = form.categoriesText.split(',').map((s) => s.trim()).filter(Boolean);
    return {
      ...baseConcurrency,
      ...slugPart,
      restaurantName: form.restaurantName.trim(),
      cuisine: form.cuisine.trim(),
      chefNote: form.chefNote.trim(),
      openingHours,
      categories,
      sortOrder: Number(form.sortOrder) || 0,
    };
  }
  if (contentType === 'DINING_ITEM') {
    return {
      ...baseConcurrency,
      ...slugPart,
      diningId: form.diningId.trim() || 'veranda',
      category: form.category.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      currency: form.currency,
      dietary: form.dietary.trim(),
      available: Boolean(form.available),
      sortOrder: Number(form.sortOrder) || 0,
    };
  }
  if (contentType === 'GALLERY') {
    return {
      ...baseConcurrency,
      ...slugPart,
      title: form.title.trim(),
      caption: form.caption.trim(),
      category: form.category.trim(),
      altText: form.altText.trim(),
      featured: Boolean(form.featured),
      sortOrder: Number(form.sortOrder) || 0,
    };
  }
  if (contentType === 'TESTIMONIAL') {
    return {
      ...baseConcurrency,
      ...slugPart,
      quote: form.quote.trim(),
      guestName: form.guestName.trim(),
      origin: form.origin.trim(),
      stayNote: form.stayNote.trim(),
      rating: form.rating ? Number(form.rating) : null,
      sortOrder: Number(form.sortOrder) || 0,
    };
  }
  if (contentType === 'SETTINGS') {
    const socials = form.socialsText
      .split('\n')
      .map((line) => line.split('|').map((p) => p.trim()))
      .filter(([label, handle, href]) => label && handle && href)
      .map(([label, handle, href]) => ({ label, handle, href }));
    return {
      ...baseConcurrency,
      ...slugPart,
      hotelName: form.hotelName.trim(),
      tagline: form.tagline.trim(),
      heroSubcopy: form.heroSubcopy.trim(),
      contact: {
        phone: form.phone.trim(),
        conciergeEmail: form.conciergeEmail.trim(),
        reservationsEmail: form.reservationsEmail.trim() || form.conciergeEmail.trim(),
        eventsEmail: form.eventsEmail.trim() || form.conciergeEmail.trim(),
      },
      address: {
        street: form.street.trim(),
        city: form.city.trim(),
        postalCode: form.postalCode.trim(),
        region: form.region.trim(),
        full: form.fullAddress.trim(),
      },
      hours: {
        checkIn: form.checkIn.trim(),
        checkOut: form.checkOut.trim(),
        frontDesk: form.frontDesk.trim(),
      },
      socials,
      aboutContent: {
        eyebrow: form.aboutEyebrow.trim(),
        title: form.aboutTitle.trim(),
        description: form.aboutDescription.trim(),
        body: form.aboutBody.trim(),
      },
      footerContent: {
        blurb: form.footerBlurb.trim(),
        copyright: form.footerCopyright.trim(),
      },
    };
  }
  return baseConcurrency;
}

const INPUT_CLASS =
  'mt-1 w-full rounded-sm border elara-hairline bg-white px-3 py-2 text-sm text-elara-dark focus:border-elara-forest focus:outline-none';

export function ContentForm({
  contentType,
  item = null,
  saving = false,
  actionBusy = false,
  serverError = '',
  onSave,
  onCancel,
  onPublish,
  onUnpublish,
  onArchive,
  onRestore,
  onUploadAsset,
  onDeleteAsset,
}) {
  const [form, setForm] = useState(() => buildInitialState(contentType, item));
  const [fieldErrors, setFieldErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setForm(buildInitialState(contentType, item));
    setFieldErrors({});
    setDirty(false);
  }, [contentType, item]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validateFormState(contentType, form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    await onSave(toPayload(contentType, form, item));
    setDirty(false);
  };

  const attachedAssets = [];
  if (item?.imageAsset) attachedAssets.push({ ...item.imageAsset, label: 'Primary image' });
  if (item?.heroImageAsset) attachedAssets.push({ ...item.heroImageAsset, label: 'Hero image' });
  if (item?.aboutImageAsset) attachedAssets.push({ ...item.aboutImageAsset, label: 'About image' });
  for (const sec of item?.secondaryImageAssets || []) {
    if (sec) attachedAssets.push({ ...sec, label: 'Secondary image' });
  }

  return (
    <div className="space-y-6 bg-white p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b elara-hairline pb-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 id="content-editor-modal-title" className="font-display text-2xl text-elara-dark">
              {item ? 'Edit content' : 'Create draft'}
            </h2>
            {item && <ContentStatusBadge status={item.status} />}
          </div>
          {item && (
            <p className="mt-1 text-xs text-elara-muted">
              Version {item.version ?? 1} · Last updated {formatDateTimeDDMMYYYY(item.updatedAt)}
              {item.updatedBy ? ` by ${item.updatedBy}` : ''}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline px-3 py-1.5 font-ui text-xs font-medium text-elara-charcoal transition-colors hover:bg-elara-cream"
          >
            <EyeIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{previewOpen ? 'Hide preview' : 'Preview'}</span>
          </button>
          {item && (
            <>
              <PublishButton
                status={item.status}
                busy={actionBusy}
                onPublish={() => onPublish(item)}
                onUnpublish={() => onUnpublish(item)}
              />
              <ArchiveButton
                status={item.status}
                itemLabel={item.name || item.title || item.restaurantName || item.guestName || item.id}
                busy={actionBusy}
                onArchive={() => onArchive(item)}
                onRestore={() => onRestore(item)}
              />
            </>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close content editor"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border elara-hairline text-elara-muted transition-colors hover:bg-elara-ivory hover:text-elara-dark"
            >
              <XIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <UnsavedChangesGuard dirty={dirty} />

      {serverError && (
        <div role="alert" className="rounded-sm border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {serverError}
        </div>
      )}

      {previewOpen && (
        <div className="rounded-sm border border-elara-gold/40 bg-elara-ivory p-4 text-sm">
          <p className="font-ui text-[10px] uppercase tracking-[0.16em] text-elara-gold">
            Live Draft Preview
          </p>
          <p className="mt-1 font-display text-xl text-elara-dark">
            {form.name || form.title || form.restaurantName || form.guestName || form.hotelName}
          </p>
          <p className="mt-1 text-elara-muted">
            {form.summary || form.chefNote || form.description || form.quote || form.heroSubcopy || form.caption}
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {contentType === 'FACILITY' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Name *
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.name && <p className="mt-1 text-xs text-red-800">{fieldErrors.name}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Slug
                <input
                  type="text"
                  value={form.slug}
                  onChange={(e) => updateField('slug', e.target.value)}
                  placeholder="auto-generated-from-name"
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Category *
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.category && <p className="mt-1 text-xs text-red-800">{fieldErrors.category}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Hours *
                <input
                  type="text"
                  value={form.hours}
                  onChange={(e) => updateField('hours', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.hours && <p className="mt-1 text-xs text-red-800">{fieldErrors.hours}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Summary *
                <textarea
                  rows={3}
                  value={form.summary}
                  onChange={(e) => updateField('summary', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.summary && <p className="mt-1 text-xs text-red-800">{fieldErrors.summary}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Highlights (one per line)
                <textarea
                  rows={3}
                  value={form.highlightsText}
                  onChange={(e) => updateField('highlightsText', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Icon Key
                <input
                  type="text"
                  value={form.iconKey}
                  onChange={(e) => updateField('iconKey', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Sort Order
                <input
                  type="number"
                  min={0}
                  value={form.sortOrder}
                  onChange={(e) => updateField('sortOrder', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        )}

        {contentType === 'DINING_OVERVIEW' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Restaurant Name *
                <input
                  type="text"
                  value={form.restaurantName}
                  onChange={(e) => updateField('restaurantName', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.restaurantName && <p className="mt-1 text-xs text-red-800">{fieldErrors.restaurantName}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Cuisine *
                <input
                  type="text"
                  value={form.cuisine}
                  onChange={(e) => updateField('cuisine', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.cuisine && <p className="mt-1 text-xs text-red-800">{fieldErrors.cuisine}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Chef Note *
                <textarea
                  rows={3}
                  value={form.chefNote}
                  onChange={(e) => updateField('chefNote', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.chefNote && <p className="mt-1 text-xs text-red-800">{fieldErrors.chefNote}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Opening Hours (Service | Hours per line)
                <textarea
                  rows={4}
                  value={form.openingHoursText}
                  onChange={(e) => updateField('openingHoursText', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Menu Categories (comma-separated)
                <input
                  type="text"
                  value={form.categoriesText}
                  onChange={(e) => updateField('categoriesText', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        )}

        {contentType === 'DINING_ITEM' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Dish Name *
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.name && <p className="mt-1 text-xs text-red-800">{fieldErrors.name}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Category *
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.category && <p className="mt-1 text-xs text-red-800">{fieldErrors.category}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Price (INR) *
                <input
                  type="number"
                  min={0}
                  value={form.price}
                  onChange={(e) => updateField('price', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.price && <p className="mt-1 text-xs text-red-800">{fieldErrors.price}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Dietary Label
                <input
                  type="text"
                  value={form.dietary}
                  onChange={(e) => updateField('dietary', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Description *
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.description && <p className="mt-1 text-xs text-red-800">{fieldErrors.description}</p>}
            </div>
            <div className="flex items-center gap-2">
              <input
                id="dining-item-available"
                type="checkbox"
                checked={form.available}
                onChange={(e) => updateField('available', e.target.checked)}
              />
              <label htmlFor="dining-item-available" className="text-sm text-elara-dark">
                Available on public menu
              </label>
            </div>
          </div>
        )}

        {contentType === 'GALLERY' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Title *
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.title && <p className="mt-1 text-xs text-red-800">{fieldErrors.title}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Category *
                <input
                  type="text"
                  value={form.category}
                  onChange={(e) => updateField('category', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.category && <p className="mt-1 text-xs text-red-800">{fieldErrors.category}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Alt Text *
                <input
                  type="text"
                  value={form.altText}
                  onChange={(e) => updateField('altText', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.altText && <p className="mt-1 text-xs text-red-800">{fieldErrors.altText}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Caption
                <textarea
                  rows={2}
                  value={form.caption}
                  onChange={(e) => updateField('caption', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="gallery-featured"
                type="checkbox"
                checked={form.featured}
                onChange={(e) => updateField('featured', e.target.checked)}
              />
              <label htmlFor="gallery-featured" className="text-sm text-elara-dark">
                Featured photograph
              </label>
            </div>
          </div>
        )}

        {contentType === 'TESTIMONIAL' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Guest Name *
                <input
                  type="text"
                  value={form.guestName}
                  onChange={(e) => updateField('guestName', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.guestName && <p className="mt-1 text-xs text-red-800">{fieldErrors.guestName}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Origin *
                <input
                  type="text"
                  value={form.origin}
                  onChange={(e) => updateField('origin', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.origin && <p className="mt-1 text-xs text-red-800">{fieldErrors.origin}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Stay Note *
                <input
                  type="text"
                  value={form.stayNote}
                  onChange={(e) => updateField('stayNote', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.stayNote && <p className="mt-1 text-xs text-red-800">{fieldErrors.stayNote}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Rating (1-5)
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={form.rating}
                  onChange={(e) => updateField('rating', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Quote *
                <textarea
                  rows={3}
                  value={form.quote}
                  onChange={(e) => updateField('quote', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.quote && <p className="mt-1 text-xs text-red-800">{fieldErrors.quote}</p>}
            </div>
          </div>
        )}

        {contentType === 'SETTINGS' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Hotel Name *
                <input
                  type="text"
                  value={form.hotelName}
                  onChange={(e) => updateField('hotelName', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.hotelName && <p className="mt-1 text-xs text-red-800">{fieldErrors.hotelName}</p>}
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Tagline *
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => updateField('tagline', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
              {fieldErrors.tagline && <p className="mt-1 text-xs text-red-800">{fieldErrors.tagline}</p>}
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Hero Subcopy *
                <textarea
                  rows={2}
                  value={form.heroSubcopy}
                  onChange={(e) => updateField('heroSubcopy', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Phone *
                <input
                  type="text"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Concierge Email *
                <input
                  type="email"
                  value={form.conciergeEmail}
                  onChange={(e) => updateField('conciergeEmail', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Full Address *
                <input
                  type="text"
                  value={form.fullAddress}
                  onChange={(e) => updateField('fullAddress', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Check-In Time
                <input
                  type="text"
                  value={form.checkIn}
                  onChange={(e) => updateField('checkIn', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div>
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Check-Out Time
                <input
                  type="text"
                  value={form.checkOut}
                  onChange={(e) => updateField('checkOut', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="font-ui text-xs uppercase tracking-[0.1em] text-elara-muted">
                Social Links (Label | Handle | URL per line)
                <textarea
                  rows={3}
                  value={form.socialsText}
                  onChange={(e) => updateField('socialsText', e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 border-t elara-hairline pt-4">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline px-4 py-2 font-ui text-xs font-medium text-elara-charcoal transition-colors hover:bg-elara-cream"
            >
              <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel</span>
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-elara-forest px-5 py-2 font-ui text-xs font-medium text-elara-ivory transition-colors hover:bg-elara-dark disabled:opacity-50"
          >
            <FloppyDiskIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving…' : item ? 'Save changes' : 'Create draft'}</span>
          </button>
        </div>
      </form>

      {item && (
        <div className="space-y-4 border-t elara-hairline pt-6">
          <h3 className="font-ui text-xs font-medium uppercase tracking-[0.14em] text-elara-muted">
            Editorial Images
          </h3>
          <ContentImageGallery
            assets={attachedAssets}
            busy={actionBusy}
            onDeleteAsset={(assetId) => onDeleteAsset(item, assetId)}
          />
          <ContentImageUploader
            label={
              contentType === 'DINING_OVERVIEW'
                ? 'Upload restaurant hero photo'
                : contentType === 'DINING_ITEM'
                  ? 'Upload menu photo'
                  : contentType === 'SETTINGS'
                    ? 'Upload hero image'
                    : 'Upload image'
            }
            field={contentType === 'DINING_OVERVIEW' || contentType === 'SETTINGS' ? 'heroImage' : 'image'}
            busy={actionBusy}
            onUpload={(file, opts) => onUploadAsset(item, file, opts)}
          />
          {contentType === 'DINING_OVERVIEW' && (
            <ContentImageUploader
              label="Add restaurant gallery photo"
              field="secondaryImage"
              busy={actionBusy}
              onUpload={(file, opts) => onUploadAsset(item, file, opts)}
            />
          )}
        </div>
      )}
    </div>
  );
}

export default ContentForm;
