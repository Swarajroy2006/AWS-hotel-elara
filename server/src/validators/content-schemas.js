import { z } from 'zod';

export const CONTENT_TYPES = [
  'FACILITY',
  'DINING_OVERVIEW',
  'DINING_ITEM',
  'GALLERY',
  'TESTIMONIAL',
  'SETTINGS',
];

export const CONTENT_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

export const ALLOWED_CONTENT_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
];

export const ALLOWED_CURRENCIES = ['INR'];

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const contentTypeSchema = z.enum(CONTENT_TYPES);
export const contentStatusSchema = z.enum(CONTENT_STATUSES);

export const contentSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(100)
  .regex(slugRegex, 'Slug must contain lowercase letters, numbers, and single hyphens only.');

const safeUrlOrPathSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    if (!value) return false;
    if (value.startsWith('/')) {
      return !value.startsWith('//') && !value.includes('..');
    }
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Must be a valid HTTP(S) URL or safe relative path.');

export const contentAssetMetadataSchema = z
  .object({
    assetId: z.string().trim().min(1).max(128),
    altText: z.string().trim().max(240).optional().default(''),
  })
  .strict();

export const contentAssetUploadBodySchema = z
  .object({
    altText: z.string().trim().max(240).optional().default(''),
    field: z.enum(['image', 'heroImage', 'secondaryImage', 'aboutImage']).optional().default('image'),
  })
  .strict();

const facilityBaseSchema = z
  .object({
    id: z.string().trim().min(2).max(100).regex(slugRegex).optional(),
    slug: contentSlugSchema.optional(),
    name: z.string().trim().min(2).max(120),
    category: z.string().trim().min(2).max(80),
    summary: z.string().trim().min(10).max(600),
    description: z.string().trim().max(4000).optional().default(''),
    hours: z.string().trim().min(2).max(120),
    highlights: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
    iconKey: z.string().trim().min(1).max(60).default('Sparkles'),
    imageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    imageAltText: z.string().trim().max(240).optional().default(''),
    sortOrder: z.number().int().min(0).max(100000).optional(),
    status: contentStatusSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const facilityCreateSchema = facilityBaseSchema;
export const facilityUpdateSchema = facilityBaseSchema.partial().strict();

const openingHourSlotSchema = z
  .object({
    service: z.string().trim().min(1).max(120),
    hours: z.string().trim().min(1).max(120),
  })
  .strict();

const diningOverviewBaseSchema = z
  .object({
    id: z.string().trim().min(2).max(100).regex(slugRegex).optional(),
    slug: contentSlugSchema.optional(),
    restaurantName: z.string().trim().min(2).max(140),
    cuisine: z.string().trim().min(2).max(200),
    chefNote: z.string().trim().min(10).max(2000),
    heroImageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    secondaryImageAssetIds: z.array(z.string().trim().min(1).max(128)).max(4).optional().default([]),
    openingHours: z.array(openingHourSlotSchema).min(1).max(12),
    categories: z.array(z.string().trim().min(1).max(60)).max(20).optional().default([]),
    sortOrder: z.number().int().min(0).max(100000).optional(),
    status: contentStatusSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const diningOverviewCreateSchema = diningOverviewBaseSchema;
export const diningOverviewUpdateSchema = diningOverviewBaseSchema.partial().strict();

const diningItemBaseSchema = z
  .object({
    id: z.string().trim().min(2).max(100).regex(slugRegex).optional(),
    slug: contentSlugSchema.optional(),
    diningId: z.string().trim().min(2).max(100).default('veranda'),
    category: z.string().trim().min(2).max(80),
    name: z.string().trim().min(2).max(140),
    description: z.string().trim().min(5).max(1000),
    price: z.number().finite().nonnegative().max(1000000),
    currency: z.enum(ALLOWED_CURRENCIES).default('INR'),
    dietary: z.string().trim().max(80).optional().default(''),
    imageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    available: z.boolean().optional().default(true),
    sortOrder: z.number().int().min(0).max(100000).optional(),
    status: contentStatusSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const diningItemCreateSchema = diningItemBaseSchema;
export const diningItemUpdateSchema = diningItemBaseSchema.partial().strict();

const galleryItemBaseSchema = z
  .object({
    id: z.string().trim().min(2).max(100).regex(slugRegex).optional(),
    slug: contentSlugSchema.optional(),
    title: z.string().trim().min(2).max(140),
    caption: z.string().trim().max(500).optional().default(''),
    category: z.string().trim().min(2).max(80),
    altText: z.string().trim().min(2).max(240),
    imageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    featured: z.boolean().optional().default(false),
    sortOrder: z.number().int().min(0).max(100000).optional(),
    status: contentStatusSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const galleryItemCreateSchema = galleryItemBaseSchema;
export const galleryItemUpdateSchema = galleryItemBaseSchema.partial().strict();

const testimonialBaseSchema = z
  .object({
    id: z.string().trim().min(2).max(100).regex(slugRegex).optional(),
    slug: contentSlugSchema.optional(),
    quote: z.string().trim().min(10).max(1200),
    guestName: z.string().trim().min(2).max(120),
    origin: z.string().trim().min(2).max(120),
    stayNote: z.string().trim().min(2).max(160),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    imageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    sortOrder: z.number().int().min(0).max(100000).optional(),
    status: contentStatusSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const testimonialCreateSchema = testimonialBaseSchema;
export const testimonialUpdateSchema = testimonialBaseSchema.partial().strict();

const socialLinkSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    handle: z.string().trim().min(1).max(80),
    href: safeUrlOrPathSchema,
  })
  .strict();

const siteSettingsBaseSchema = z
  .object({
    id: z.string().trim().min(2).max(100).regex(slugRegex).optional(),
    slug: contentSlugSchema.optional(),
    hotelName: z.string().trim().min(2).max(120),
    tagline: z.string().trim().min(2).max(180),
    heroSubcopy: z.string().trim().min(5).max(500),
    contact: z
      .object({
        phone: z.string().trim().min(5).max(40),
        conciergeEmail: z.string().trim().email().max(254),
        reservationsEmail: z.string().trim().email().max(254),
        eventsEmail: z.string().trim().email().max(254),
      })
      .strict(),
    address: z
      .object({
        street: z.string().trim().min(2).max(160),
        city: z.string().trim().min(2).max(120),
        postalCode: z.string().trim().min(2).max(20),
        region: z.string().trim().min(2).max(120),
        full: z.string().trim().min(5).max(320),
      })
      .strict(),
    hours: z
      .object({
        checkIn: z.string().trim().min(2).max(60),
        checkOut: z.string().trim().min(2).max(60),
        frontDesk: z.string().trim().min(2).max(80),
      })
      .strict(),
    socials: z.array(socialLinkSchema).max(10).default([]),
    heroImageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    aboutImageAssetId: z.string().trim().min(1).max(128).nullable().optional(),
    aboutContent: z
      .object({
        eyebrow: z.string().trim().min(2).max(80),
        title: z.string().trim().min(5).max(200),
        description: z.string().trim().min(10).max(800),
        body: z.string().trim().max(2000).optional().default(''),
      })
      .strict()
      .optional(),
    footerContent: z
      .object({
        blurb: z.string().trim().min(5).max(500),
        copyright: z.string().trim().max(200).optional().default(''),
      })
      .strict()
      .optional(),
    sortOrder: z.number().int().min(0).max(100000).optional(),
    status: contentStatusSchema.optional(),
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export const siteSettingsCreateSchema = siteSettingsBaseSchema;
export const siteSettingsUpdateSchema = siteSettingsBaseSchema.partial().strict();

export const contentListQuerySchema = z
  .object({
    type: contentTypeSchema.optional(),
    status: contentStatusSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().trim().min(1).max(1024).optional(),
  })
  .strict();

export const contentTransitionSchema = z
  .object({
    expectedVersion: z.number().int().min(1).optional(),
    expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const contentReorderSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(128),
            sortOrder: z.number().int().min(0).max(100000),
            expectedVersion: z.number().int().min(1).optional(),
            expectedUpdatedAt: z.string().trim().min(1).max(64).optional(),
          })
          .strict()
      )
      .min(1)
      .max(200)
      .refine((items) => {
        const ids = new Set(items.map((item) => item.id));
        const orders = new Set(items.map((item) => item.sortOrder));
        return ids.size === items.length && orders.size === items.length;
      }, 'Duplicate content IDs or duplicate sortOrder values are not allowed.'),
  })
  .strict();
