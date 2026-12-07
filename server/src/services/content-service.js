import { randomUUID } from 'node:crypto';
import { AppError } from '../utils/app-error.js';
import { logger, errorFields } from '../utils/logger.js';
import { publicContentCache } from './content-cache.js';
import {
  deleteContentImage,
  getContentImageUrl,
  uploadContentImage,
} from './s3-service.js';
import {
  deleteContentImageFromCloudinary,
  uploadContentImageToCloudinary,
} from './cloudinary-service.js';
import {
  CONTENT_STATUSES,
  CONTENT_TYPES,
  contentListQuerySchema,
  contentReorderSchema,
  contentTransitionSchema,
  diningItemCreateSchema,
  diningItemUpdateSchema,
  diningOverviewCreateSchema,
  diningOverviewUpdateSchema,
  facilityCreateSchema,
  facilityUpdateSchema,
  galleryItemCreateSchema,
  galleryItemUpdateSchema,
  siteSettingsCreateSchema,
  siteSettingsUpdateSchema,
  testimonialCreateSchema,
  testimonialUpdateSchema,
} from '../validators/content-schemas.js';

const TYPE_ALIASES = {
  FACILITY: 'FACILITY',
  FACILITIES: 'FACILITY',
  DINING_OVERVIEW: 'DINING_OVERVIEW',
  DINING: 'DINING_OVERVIEW',
  'DINING-OVERVIEW': 'DINING_OVERVIEW',
  DINING_ITEM: 'DINING_ITEM',
  'DINING-ITEM': 'DINING_ITEM',
  'DINING-ITEMS': 'DINING_ITEM',
  GALLERY: 'GALLERY',
  TESTIMONIAL: 'TESTIMONIAL',
  TESTIMONIALS: 'TESTIMONIAL',
  SETTINGS: 'SETTINGS',
  SETTING: 'SETTINGS',
};

const CREATE_SCHEMAS = {
  FACILITY: facilityCreateSchema,
  DINING_OVERVIEW: diningOverviewCreateSchema,
  DINING_ITEM: diningItemCreateSchema,
  GALLERY: galleryItemCreateSchema,
  TESTIMONIAL: testimonialCreateSchema,
  SETTINGS: siteSettingsCreateSchema,
};

const UPDATE_SCHEMAS = {
  FACILITY: facilityUpdateSchema,
  DINING_OVERVIEW: diningOverviewUpdateSchema,
  DINING_ITEM: diningItemUpdateSchema,
  GALLERY: galleryItemUpdateSchema,
  TESTIMONIAL: testimonialUpdateSchema,
  SETTINGS: siteSettingsUpdateSchema,
};

const CACHE_PREFIX_BY_TYPE = {
  FACILITY: 'facilities',
  DINING_OVERVIEW: 'dining',
  DINING_ITEM: 'dining',
  GALLERY: 'gallery',
  TESTIMONIAL: 'testimonials',
  SETTINGS: 'settings',
};

export function normalizeContentType(rawType) {
  const key = String(rawType || '').trim().toUpperCase();
  const normalized = TYPE_ALIASES[key];
  if (!normalized || !CONTENT_TYPES.includes(normalized)) {
    throw new AppError(400, 'Unsupported editorial content type.', 'INVALID_CONTENT_TYPE');
  }
  return normalized;
}

export function normalizeSlug(rawSlug, fallbackSource = '') {
  const base = (rawSlug || fallbackSource || '')
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);

  if (!base || base.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(base)) {
    throw new AppError(
      400,
      'A valid slug (lowercase letters, numbers, and hyphens) is required.',
      'INVALID_SLUG'
    );
  }
  return base;
}

export function normalizeSortOrder(value, fallback = 0) {
  if (value === undefined || value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 100000) {
    throw new AppError(400, 'sortOrder must be a non-negative integer.', 'INVALID_SORT_ORDER');
  }
  return parsed;
}

export function padSortOrder(sortOrder = 0) {
  return String(Math.max(0, Math.min(999999, Number(sortOrder) || 0))).padStart(6, '0');
}

function invalidateCacheForType(contentType) {
  const prefix = CACHE_PREFIX_BY_TYPE[contentType];
  if (prefix) {
    publicContentCache.invalidate(prefix);
  } else {
    publicContentCache.invalidateAll();
  }
}

async function resolveAssetProjection(asset, { admin = false } = {}) {
  if (!asset || !asset.key) return null;
  const url = await getContentImageUrl(asset);
  if (admin) {
    return {
      assetId: asset.assetId,
      key: asset.key,
      mimeType: asset.mimeType || 'image/jpeg',
      size: asset.size ?? null,
      width: asset.width ?? null,
      height: asset.height ?? null,
      altText: asset.altText || '',
      visibility: asset.visibility || 'public',
      uploadedBy: asset.uploadedBy || null,
      createdAt: asset.createdAt || null,
      updatedAt: asset.updatedAt || null,
      url,
    };
  }
  return {
    assetId: asset.assetId,
    altText: asset.altText || '',
    width: asset.width ?? null,
    height: asset.height ?? null,
    url,
  };
}

export async function projectContentItem(item, { admin = false } = {}) {
  if (!item) return null;
  const type = item.contentType;

  const basePublic = {
    id: item.contentId,
    slug: item.slug,
    sortOrder: item.sortOrder ?? 0,
    updatedAt: item.updatedAt,
    publishedAt: item.publishedAt || null,
  };

  const baseAdmin = {
    ...basePublic,
    contentType: type,
    status: item.status,
    version: item.version ?? 1,
    createdAt: item.createdAt,
    createdBy: item.createdBy || null,
    updatedBy: item.updatedBy || null,
  };

  const base = admin ? baseAdmin : basePublic;

  if (type === 'FACILITY') {
    const imageAsset = await resolveAssetProjection(item.imageAsset, { admin });
    return {
      ...base,
      name: item.name,
      category: item.category,
      summary: item.summary,
      description: item.description || '',
      hours: item.hours,
      highlights: Array.isArray(item.highlights) ? item.highlights : [],
      iconKey: item.iconKey || 'Sparkles',
      image: imageAsset?.url || null,
      imageAltText: item.imageAltText || imageAsset?.altText || item.name,
      imageAsset,
    };
  }

  if (type === 'DINING_OVERVIEW') {
    const heroImageAsset = await resolveAssetProjection(item.heroImageAsset, { admin });
    const secondaryImageAssets = await Promise.all(
      (item.secondaryImageAssets || []).map((asset) => resolveAssetProjection(asset, { admin }))
    );
    return {
      ...base,
      restaurantName: item.restaurantName,
      cuisine: item.cuisine,
      chefNote: item.chefNote,
      openingHours: Array.isArray(item.openingHours) ? item.openingHours : [],
      categories: Array.isArray(item.categories) ? item.categories : [],
      heroImage: heroImageAsset?.url || null,
      heroImageAsset,
      secondaryImages: secondaryImageAssets.filter(Boolean).map((a) => a.url),
      secondaryImageAssets: secondaryImageAssets.filter(Boolean),
    };
  }

  if (type === 'DINING_ITEM') {
    const imageAsset = await resolveAssetProjection(item.imageAsset, { admin });
    return {
      ...base,
      diningId: item.diningId,
      category: item.category,
      name: item.name,
      description: item.description,
      price: item.price,
      currency: item.currency || 'INR',
      dietary: item.dietary || '',
      available: item.available !== false,
      image: imageAsset?.url || null,
      imageAsset,
    };
  }

  if (type === 'GALLERY') {
    const imageAsset = await resolveAssetProjection(item.imageAsset, { admin });
    return {
      ...base,
      title: item.title,
      caption: item.caption || '',
      category: item.category,
      altText: item.altText || item.title,
      featured: Boolean(item.featured),
      image: imageAsset?.url || null,
      imageAsset,
    };
  }

  if (type === 'TESTIMONIAL') {
    const imageAsset = await resolveAssetProjection(item.imageAsset, { admin });
    return {
      ...base,
      quote: item.quote,
      guestName: item.guestName,
      guest: item.guestName,
      origin: item.origin,
      stayNote: item.stayNote,
      rating: item.rating ?? null,
      image: imageAsset?.url || null,
      imageAsset,
    };
  }

  if (type === 'SETTINGS') {
    const heroImageAsset = await resolveAssetProjection(item.heroImageAsset, { admin });
    const aboutImageAsset = await resolveAssetProjection(item.aboutImageAsset, { admin });
    return {
      ...base,
      hotelName: item.hotelName,
      tagline: item.tagline,
      heroSubcopy: item.heroSubcopy,
      contact: item.contact,
      address: item.address,
      hours: item.hours,
      socials: Array.isArray(item.socials) ? item.socials : [],
      heroImage: heroImageAsset?.url || null,
      heroImageAsset,
      aboutImage: aboutImageAsset?.url || null,
      aboutImageAsset,
      aboutContent: item.aboutContent || null,
      footerContent: item.footerContent || null,
    };
  }

  return base;
}

async function resolveInputAsset(repository, assetId, contentType, contentId) {
  if (assetId === undefined) return undefined;
  if (assetId === null) return null;
  const asset = await repository.getContentAsset(assetId);
  if (!asset) {
    throw new AppError(400, `Referenced image asset "${assetId}" does not exist.`, 'INVALID_ASSET_REFERENCE');
  }
  if (asset.ownerContentType && asset.ownerContentType !== contentType) {
    throw new AppError(400, 'Image asset does not belong to this content type.', 'INVALID_ASSET_OWNER');
  }
  if (asset.ownerContentId && contentId && asset.ownerContentId !== contentId) {
    throw new AppError(400, 'Image asset belongs to a different content item.', 'INVALID_ASSET_OWNER');
  }
  return asset;
}

export async function assertPublishable(type, item, repository) {
  const errors = [];

  const requireAsset = (asset, label) => {
    if (!asset || !asset.key) {
      errors.push(`${label} is required before publishing.`);
    }
  };

  if (type === 'FACILITY') {
    if (!item.name?.trim()) errors.push('Facility name is required.');
    if (!item.category?.trim()) errors.push('Facility category is required.');
    if (!item.summary?.trim()) errors.push('Facility summary is required.');
    if (!item.hours?.trim()) errors.push('Facility hours are required.');
    requireAsset(item.imageAsset, 'Facility image');
  } else if (type === 'DINING_OVERVIEW') {
    if (!item.restaurantName?.trim()) errors.push('Restaurant name is required.');
    if (!item.cuisine?.trim()) errors.push('Cuisine is required.');
    if (!item.chefNote?.trim()) errors.push('Chef note is required.');
    if (!Array.isArray(item.openingHours) || item.openingHours.length === 0) {
      errors.push('At least one opening hours slot is required.');
    }
    requireAsset(item.heroImageAsset, 'Restaurant hero image');
    if (repository) {
      const menuResult = await repository.listContent({ contentType: 'DINING_ITEM', limit: 200 });
      const items = (menuResult.items || []).filter((m) => m.diningId === item.contentId && m.status !== 'ARCHIVED');
      for (const menuItem of items) {
        if (typeof menuItem.price !== 'number' || !Number.isFinite(menuItem.price) || menuItem.price < 0) {
          errors.push(`Menu item "${menuItem.name}" has an invalid price.`);
        }
        if (menuItem.currency !== 'INR') {
          errors.push(`Menu item "${menuItem.name}" must use INR currency.`);
        }
      }
    }
  } else if (type === 'DINING_ITEM') {
    if (!item.diningId?.trim()) errors.push('Dining overview reference is required.');
    if (!item.category?.trim()) errors.push('Menu item category is required.');
    if (!item.name?.trim()) errors.push('Menu item name is required.');
    if (!item.description?.trim()) errors.push('Menu item description is required.');
    if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0) {
      errors.push('Menu item price must be a non-negative number.');
    }
    if (item.currency !== 'INR') errors.push('Menu item currency must be INR.');
    requireAsset(item.imageAsset, 'Menu item image');
  } else if (type === 'GALLERY') {
    if (!item.title?.trim()) errors.push('Gallery title is required.');
    if (!item.category?.trim()) errors.push('Gallery category is required.');
    if (!item.altText?.trim()) errors.push('Gallery alt text is required.');
    requireAsset(item.imageAsset, 'Gallery image');
  } else if (type === 'TESTIMONIAL') {
    if (!item.quote?.trim()) errors.push('Testimonial quote is required.');
    if (!item.guestName?.trim()) errors.push('Guest name is required.');
    if (!item.origin?.trim()) errors.push('Guest origin is required.');
    if (!item.stayNote?.trim()) errors.push('Stay note is required.');
  } else if (type === 'SETTINGS') {
    if (!item.hotelName?.trim()) errors.push('Hotel name is required.');
    if (!item.tagline?.trim()) errors.push('Tagline is required.');
    if (!item.heroSubcopy?.trim()) errors.push('Hero subcopy is required.');
    if (!item.contact?.phone?.trim() || !item.contact?.conciergeEmail?.trim()) {
      errors.push('Contact phone and concierge email are required.');
    }
    if (!item.address?.full?.trim()) errors.push('Full address is required.');
    if (!item.hours?.checkIn?.trim() || !item.hours?.checkOut?.trim()) {
      errors.push('Check-in and check-out hours are required.');
    }
    requireAsset(item.heroImageAsset, 'Homepage hero image');
  }

  if (errors.length > 0) {
    throw new AppError(422, errors.join(' '), 'PUBLISH_VALIDATION_FAILED');
  }
}

export function assertStatusTransition(currentStatus, targetStatus) {
  if (!CONTENT_STATUSES.includes(targetStatus)) {
    throw new AppError(400, 'Invalid content status.', 'INVALID_CONTENT_STATUS');
  }
  if (currentStatus === targetStatus) return;

  const allowed = {
    DRAFT: ['PUBLISHED', 'ARCHIVED'],
    PUBLISHED: ['DRAFT', 'ARCHIVED'],
    ARCHIVED: ['DRAFT'],
  };

  if (!allowed[currentStatus]?.includes(targetStatus)) {
    throw new AppError(
      409,
      `Cannot transition content from ${currentStatus} to ${targetStatus}.`,
      'INVALID_STATUS_TRANSITION'
    );
  }
}

// --- Public Read Services (cached) ---

async function getCachedPublicData(cacheKey, loader) {
  const cached = publicContentCache.get(cacheKey);
  if (cached) return cached;
  const { payload, lastModified } = await loader();
  return publicContentCache.set(cacheKey, payload, { lastModified });
}

export async function getPublicFacilities(repository) {
  return getCachedPublicData('facilities:list', async () => {
    const result = await repository.listContent({
      contentType: 'FACILITY',
      status: 'PUBLISHED',
      limit: 100,
    });
    const sorted = [...result.items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const facilities = await Promise.all(sorted.map((item) => projectContentItem(item, { admin: false })));
    const latest = sorted.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), '');
    return {
      payload: { success: true, facilities },
      lastModified: latest || new Date().toISOString(),
    };
  });
}

export async function getPublicFacilityBySlug(repository, slug) {
  const normalized = normalizeSlug(slug);
  return getCachedPublicData(`facilities:slug:${normalized}`, async () => {
    const item = await repository.getContentBySlug('FACILITY', normalized);
    if (!item || item.status !== 'PUBLISHED') {
      throw new AppError(404, 'Facility not found.', 'CONTENT_NOT_FOUND');
    }
    const facility = await projectContentItem(item, { admin: false });
    return {
      payload: { success: true, facility },
      lastModified: item.updatedAt,
    };
  });
}

export async function getPublicDining(repository, slug = null) {
  const cacheKey = slug ? `dining:slug:${normalizeSlug(slug)}` : 'dining:overview';
  return getCachedPublicData(cacheKey, async () => {
    let overview;
    if (slug) {
      overview = await repository.getContentBySlug('DINING_OVERVIEW', normalizeSlug(slug));
      if (!overview || overview.status !== 'PUBLISHED') {
        throw new AppError(404, 'Dining venue not found.', 'CONTENT_NOT_FOUND');
      }
    } else {
      const list = await repository.listContent({
        contentType: 'DINING_OVERVIEW',
        status: 'PUBLISHED',
        limit: 20,
      });
      const sorted = [...list.items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      overview = sorted[0];
      if (!overview) {
        throw new AppError(404, 'Dining overview is not published yet.', 'CONTENT_NOT_FOUND');
      }
    }

    const menuResult = await repository.listContent({
      contentType: 'DINING_ITEM',
      status: 'PUBLISHED',
      limit: 200,
    });
    const menuItemsRaw = menuResult.items
      .filter((item) => item.diningId === overview.contentId && item.available !== false)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const [projectedOverview, projectedMenuItems] = await Promise.all([
      projectContentItem(overview, { admin: false }),
      Promise.all(menuItemsRaw.map((item) => projectContentItem(item, { admin: false }))),
    ]);

    const derivedCategories = ['All', ...new Set(projectedMenuItems.map((item) => item.category))];
    const categories =
      projectedOverview.categories?.length > 0 ? projectedOverview.categories : derivedCategories;

    const latest = [overview, ...menuItemsRaw].reduce(
      (max, item) => (item.updatedAt > max ? item.updatedAt : max),
      ''
    );

    return {
      payload: {
        success: true,
        dining: {
          ...projectedOverview,
          categories,
          menuItems: projectedMenuItems,
        },
      },
      lastModified: latest || new Date().toISOString(),
    };
  });
}

export async function getPublicGallery(repository) {
  return getCachedPublicData('gallery:list', async () => {
    const result = await repository.listContent({
      contentType: 'GALLERY',
      status: 'PUBLISHED',
      limit: 100,
    });
    const sorted = [...result.items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const images = await Promise.all(sorted.map((item) => projectContentItem(item, { admin: false })));
    const latest = sorted.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), '');
    return {
      payload: { success: true, images },
      lastModified: latest || new Date().toISOString(),
    };
  });
}

export async function getPublicTestimonials(repository) {
  return getCachedPublicData('testimonials:list', async () => {
    const result = await repository.listContent({
      contentType: 'TESTIMONIAL',
      status: 'PUBLISHED',
      limit: 100,
    });
    const sorted = [...result.items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const testimonials = await Promise.all(sorted.map((item) => projectContentItem(item, { admin: false })));
    const latest = sorted.reduce((max, item) => (item.updatedAt > max ? item.updatedAt : max), '');
    return {
      payload: { success: true, testimonials },
      lastModified: latest || new Date().toISOString(),
    };
  });
}

export async function getPublicSettings(repository) {
  return getCachedPublicData('settings:public', async () => {
    const result = await repository.listContent({
      contentType: 'SETTINGS',
      status: 'PUBLISHED',
      limit: 10,
    });
    const settingsItem = result.items[0];
    if (!settingsItem) {
      throw new AppError(404, 'Public site settings are not published yet.', 'CONTENT_NOT_FOUND');
    }
    const settings = await projectContentItem(settingsItem, { admin: false });
    return {
      payload: { success: true, settings },
      lastModified: settingsItem.updatedAt,
    };
  });
}

// --- Admin Services ---

export async function listAdminContent(repository, rawQuery = {}) {
  const query = contentListQuerySchema.parse(rawQuery);
  const result = await repository.listContent({
    contentType: query.type,
    status: query.status,
    limit: query.limit || 50,
    cursor: query.cursor,
  });
  const items = await Promise.all(result.items.map((item) => projectContentItem(item, { admin: true })));
  return {
    items,
    page: result.page,
  };
}

export async function getAdminContentItem(repository, rawType, contentId) {
  const contentType = normalizeContentType(rawType);
  const item = await repository.getContent(contentType, contentId);
  if (!item) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }
  return projectContentItem(item, { admin: true });
}

function buildContentFields(type, parsed, { current = null, slug, sortOrder } = {}) {
  if (type === 'FACILITY') {
    return {
      name: parsed.name ?? current?.name,
      category: parsed.category ?? current?.category,
      summary: parsed.summary ?? current?.summary,
      description: parsed.description ?? current?.description ?? '',
      hours: parsed.hours ?? current?.hours,
      highlights: parsed.highlights ?? current?.highlights ?? [],
      iconKey: parsed.iconKey ?? current?.iconKey ?? 'Sparkles',
      imageAltText: parsed.imageAltText ?? current?.imageAltText ?? '',
      slug,
      sortOrder,
    };
  }
  if (type === 'DINING_OVERVIEW') {
    return {
      restaurantName: parsed.restaurantName ?? current?.restaurantName,
      cuisine: parsed.cuisine ?? current?.cuisine,
      chefNote: parsed.chefNote ?? current?.chefNote,
      openingHours: parsed.openingHours ?? current?.openingHours ?? [],
      categories: parsed.categories ?? current?.categories ?? [],
      slug,
      sortOrder,
    };
  }
  if (type === 'DINING_ITEM') {
    return {
      diningId: parsed.diningId ?? current?.diningId ?? 'veranda',
      category: parsed.category ?? current?.category,
      name: parsed.name ?? current?.name,
      description: parsed.description ?? current?.description,
      price: parsed.price ?? current?.price,
      currency: parsed.currency ?? current?.currency ?? 'INR',
      dietary: parsed.dietary ?? current?.dietary ?? '',
      available: parsed.available ?? current?.available ?? true,
      slug,
      sortOrder,
    };
  }
  if (type === 'GALLERY') {
    return {
      title: parsed.title ?? current?.title,
      caption: parsed.caption ?? current?.caption ?? '',
      category: parsed.category ?? current?.category,
      altText: parsed.altText ?? current?.altText,
      featured: parsed.featured ?? current?.featured ?? false,
      slug,
      sortOrder,
    };
  }
  if (type === 'TESTIMONIAL') {
    return {
      quote: parsed.quote ?? current?.quote,
      guestName: parsed.guestName ?? current?.guestName,
      origin: parsed.origin ?? current?.origin,
      stayNote: parsed.stayNote ?? current?.stayNote,
      rating: parsed.rating !== undefined ? parsed.rating : (current?.rating ?? null),
      slug,
      sortOrder,
    };
  }
  if (type === 'SETTINGS') {
    return {
      hotelName: parsed.hotelName ?? current?.hotelName,
      tagline: parsed.tagline ?? current?.tagline,
      heroSubcopy: parsed.heroSubcopy ?? current?.heroSubcopy,
      contact: parsed.contact ?? current?.contact,
      address: parsed.address ?? current?.address,
      hours: parsed.hours ?? current?.hours,
      socials: parsed.socials ?? current?.socials ?? [],
      aboutContent: parsed.aboutContent !== undefined ? parsed.aboutContent : (current?.aboutContent ?? null),
      footerContent: parsed.footerContent !== undefined ? parsed.footerContent : (current?.footerContent ?? null),
      slug,
      sortOrder,
    };
  }
  return { slug, sortOrder };
}

export async function createAdminContentItem(repository, rawType, body, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const parsed = CREATE_SCHEMAS[contentType].parse(body);

  const fallbackName =
    parsed.name || parsed.restaurantName || parsed.title || parsed.guestName || parsed.hotelName || 'item';
  const slug = normalizeSlug(parsed.slug || parsed.id, fallbackName);
  const contentId = parsed.id || (contentType === 'SETTINGS' ? 'site-settings' : slug || `${contentType.toLowerCase()}-${randomUUID().slice(0, 8)}`);
  const sortOrder = normalizeSortOrder(parsed.sortOrder, 0);
  const status = parsed.status || 'DRAFT';
  const now = new Date().toISOString();

  const imageAsset = await resolveInputAsset(repository, parsed.imageAssetId, contentType, contentId);
  const heroImageAsset = await resolveInputAsset(repository, parsed.heroImageAssetId, contentType, contentId);
  const aboutImageAsset = await resolveInputAsset(repository, parsed.aboutImageAssetId, contentType, contentId);
  const secondaryImageAssets = Array.isArray(parsed.secondaryImageAssetIds)
    ? (await Promise.all(parsed.secondaryImageAssetIds.map((id) => resolveInputAsset(repository, id, contentType, contentId)))).filter(Boolean)
    : undefined;

  const item = {
    contentType,
    contentId,
    ...buildContentFields(contentType, parsed, { slug, sortOrder }),
    ...(imageAsset !== undefined ? { imageAsset } : {}),
    ...(heroImageAsset !== undefined ? { heroImageAsset } : {}),
    ...(aboutImageAsset !== undefined ? { aboutImageAsset } : {}),
    ...(secondaryImageAssets !== undefined ? { secondaryImageAssets } : {}),
    status,
    version: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: actorUserId || null,
    updatedBy: actorUserId || null,
    publishedAt: status === 'PUBLISHED' ? now : null,
  };

  if (status === 'PUBLISHED') {
    await assertPublishable(contentType, item, repository);
  }

  const created = await repository.createContent(item);
  if (created.status === 'PUBLISHED') {
    invalidateCacheForType(contentType);
  }
  return projectContentItem(created, { admin: true });
}

export async function updateAdminContentItem(repository, rawType, contentId, body, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const parsed = UPDATE_SCHEMAS[contentType].parse(body);
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }

  const expectedVersion = parsed.expectedVersion;
  const expectedUpdatedAt = parsed.expectedUpdatedAt;
  if (expectedVersion !== undefined && current.version !== expectedVersion) {
    throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
  }
  if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) {
    throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
  }

  const slug = parsed.slug ? normalizeSlug(parsed.slug) : current.slug;
  const sortOrder = parsed.sortOrder !== undefined ? normalizeSortOrder(parsed.sortOrder) : (current.sortOrder ?? 0);
  const nextStatus = parsed.status ?? current.status;
  if (parsed.status) {
    assertStatusTransition(current.status, nextStatus);
  }

  const imageAsset =
    parsed.imageAssetId !== undefined
      ? await resolveInputAsset(repository, parsed.imageAssetId, contentType, contentId)
      : current.imageAsset;
  const heroImageAsset =
    parsed.heroImageAssetId !== undefined
      ? await resolveInputAsset(repository, parsed.heroImageAssetId, contentType, contentId)
      : current.heroImageAsset;
  const aboutImageAsset =
    parsed.aboutImageAssetId !== undefined
      ? await resolveInputAsset(repository, parsed.aboutImageAssetId, contentType, contentId)
      : current.aboutImageAsset;
  const secondaryImageAssets =
    parsed.secondaryImageAssetIds !== undefined
      ? (await Promise.all(parsed.secondaryImageAssetIds.map((id) => resolveInputAsset(repository, id, contentType, contentId)))).filter(Boolean)
      : current.secondaryImageAssets;

  const now = new Date().toISOString();
  const updated = {
    ...current,
    ...buildContentFields(contentType, parsed, { current, slug, sortOrder }),
    ...(imageAsset !== undefined ? { imageAsset } : {}),
    ...(heroImageAsset !== undefined ? { heroImageAsset } : {}),
    ...(aboutImageAsset !== undefined ? { aboutImageAsset } : {}),
    ...(secondaryImageAssets !== undefined ? { secondaryImageAssets } : {}),
    status: nextStatus,
    version: (current.version ?? 1) + 1,
    updatedAt: now,
    updatedBy: actorUserId || current.updatedBy || null,
    publishedAt:
      nextStatus === 'PUBLISHED'
        ? (current.publishedAt || now)
        : current.publishedAt || null,
  };

  if (nextStatus === 'PUBLISHED') {
    await assertPublishable(contentType, updated, repository);
  }

  const saved = await repository.updateContent(updated, {
    previousSlug: current.slug,
    expectedVersion: expectedVersion ?? current.version,
    expectedUpdatedAt,
  });
  invalidateCacheForType(contentType);
  return projectContentItem(saved, { admin: true });
}

export async function publishAdminContentItem(repository, rawType, contentId, body = {}, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const input = contentTransitionSchema.parse(body || {});
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }
  assertStatusTransition(current.status, 'PUBLISHED');
  await assertPublishable(contentType, current, repository);

  const saved = await repository.publishContent(contentType, contentId, {
    expectedVersion: input.expectedVersion ?? current.version,
    expectedUpdatedAt: input.expectedUpdatedAt,
    actorUserId,
  });
  invalidateCacheForType(contentType);
  return projectContentItem(saved, { admin: true });
}

export async function unpublishAdminContentItem(repository, rawType, contentId, body = {}, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const input = contentTransitionSchema.parse(body || {});
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }
  assertStatusTransition(current.status, 'DRAFT');

  const saved = await repository.unpublishContent(contentType, contentId, {
    expectedVersion: input.expectedVersion ?? current.version,
    expectedUpdatedAt: input.expectedUpdatedAt,
    actorUserId,
  });
  invalidateCacheForType(contentType);
  return projectContentItem(saved, { admin: true });
}

export async function archiveAdminContentItem(repository, rawType, contentId, body = {}, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const input = contentTransitionSchema.parse(body || {});
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }
  if (current.status === 'ARCHIVED') {
    return projectContentItem(current, { admin: true });
  }
  assertStatusTransition(current.status, 'ARCHIVED');

  const saved = await repository.archiveContent(contentType, contentId, {
    expectedVersion: input.expectedVersion ?? current.version,
    expectedUpdatedAt: input.expectedUpdatedAt,
    actorUserId,
  });
  invalidateCacheForType(contentType);
  return projectContentItem(saved, { admin: true });
}

export async function restoreAdminContentItem(repository, rawType, contentId, body = {}, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const input = contentTransitionSchema.parse(body || {});
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }
  assertStatusTransition(current.status, 'DRAFT');

  const saved = await repository.restoreContent(contentType, contentId, {
    expectedVersion: input.expectedVersion ?? current.version,
    expectedUpdatedAt: input.expectedUpdatedAt,
    actorUserId,
  });
  invalidateCacheForType(contentType);
  return projectContentItem(saved, { admin: true });
}

export async function reorderAdminContentItems(repository, rawType, body, actorUserId) {
  const contentType = normalizeContentType(rawType);
  const { items } = contentReorderSchema.parse(body);

  const updatedItems = [];
  for (const entry of items) {
    const current = await repository.getContent(contentType, entry.id);
    if (!current) {
      throw new AppError(404, `Editorial content item "${entry.id}" not found.`, 'CONTENT_NOT_FOUND');
    }
    if (entry.expectedVersion !== undefined && current.version !== entry.expectedVersion) {
      throw new AppError(409, 'Content was modified by another editor. Reload and try again.', 'CONTENT_CONFLICT');
    }
    const now = new Date().toISOString();
    const saved = await repository.updateContent(
      {
        ...current,
        sortOrder: entry.sortOrder,
        version: (current.version ?? 1) + 1,
        updatedAt: now,
        updatedBy: actorUserId || current.updatedBy || null,
      },
      {
        previousSlug: current.slug,
        expectedVersion: entry.expectedVersion ?? current.version,
        expectedUpdatedAt: entry.expectedUpdatedAt,
      }
    );
    updatedItems.push(await projectContentItem(saved, { admin: true }));
  }

  invalidateCacheForType(contentType);
  return updatedItems;
}

function isAssetReferencedByItem(item, assetId) {
  if (!item || !assetId) return false;
  if (item.imageAsset?.assetId === assetId) return true;
  if (item.heroImageAsset?.assetId === assetId) return true;
  if (item.aboutImageAsset?.assetId === assetId) return true;
  if (Array.isArray(item.secondaryImageAssets)) {
    return item.secondaryImageAssets.some((asset) => asset?.assetId === assetId);
  }
  return false;
}

async function deleteStoredContentImage(asset, contentType, contentId) {
  if (asset?.provider === 'cloudinary') {
    await deleteContentImageFromCloudinary(
      asset.publicId || asset.key,
      contentType,
      contentId
    );
    return;
  }
  if (asset?.key && !asset.key.startsWith('/images/')) {
    await deleteContentImage(asset.key);
  }
}

export async function uploadAndAttachContentAsset(
  repository,
  { rawType, contentId, file, altText = '', field = 'image', actorUserId },
  { uploadDiningImage = uploadContentImageToCloudinary } = {}
) {
  const contentType = normalizeContentType(rawType);
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }

  const isDiningImage = ['DINING_OVERVIEW', 'DINING_ITEM'].includes(contentType);
  const asset = isDiningImage
    ? await uploadDiningImage(contentType, contentId, file, actorUserId, { altText })
    : await uploadContentImage(contentType, contentId, file, actorUserId, { altText });
  try {
    const updatedItem = await repository.attachContentAsset(contentType, contentId, asset, {
      field,
      actorUserId,
    });
    invalidateCacheForType(contentType);
    return {
      asset: await resolveAssetProjection(asset, { admin: true }),
      item: await projectContentItem(updatedItem, { admin: true }),
    };
  } catch (metadataError) {
    try {
      await deleteStoredContentImage(asset, contentType, contentId);
    } catch (cleanupError) {
      logger.error('content.asset_upload_metadata_and_cleanup_failed', {
        key: asset.key,
        metadataError: errorFields(metadataError),
        cleanupError: errorFields(cleanupError),
      });
      throw new AppError(
        500,
        'The image could not be attached and storage cleanup failed.',
        'IMAGE_CLEANUP_FAILED'
      );
    }
    throw metadataError;
  }
}

export async function removeContentAsset(
  repository,
  { rawType, contentId, assetId, actorUserId }
) {
  const contentType = normalizeContentType(rawType);
  const current = await repository.getContent(contentType, contentId);
  if (!current) {
    throw new AppError(404, 'Editorial content item not found.', 'CONTENT_NOT_FOUND');
  }

  const asset = await repository.getContentAsset(assetId);
  if (!asset) {
    throw new AppError(404, 'Content asset not found.', 'ASSET_NOT_FOUND');
  }

  // Check if any PUBLISHED content item still references this asset
  const publishedOfType = await repository.listContent({
    contentType,
    status: 'PUBLISHED',
    limit: 200,
  });
  const referencedByPublished = (publishedOfType.items || []).some((item) =>
    isAssetReferencedByItem(item, assetId)
  );
  if (referencedByPublished) {
    throw new AppError(
      409,
      'Cannot delete an image that is referenced by published content. Unpublish or replace the image first.',
      'ASSET_IN_USE'
    );
  }

  const updatedItem = await repository.detachContentAsset(contentType, contentId, assetId, {
    actorUserId,
  });

  try {
    await deleteStoredContentImage(asset, contentType, contentId);
  } catch (storageError) {
    logger.error('content.asset_storage_delete_failed', {
      assetId,
      key: asset.key,
      error: errorFields(storageError),
    });
    throw storageError;
  }

  invalidateCacheForType(contentType);
  return {
    deletedAssetId: assetId,
    item: await projectContentItem(updatedItem, { admin: true }),
  };
}
