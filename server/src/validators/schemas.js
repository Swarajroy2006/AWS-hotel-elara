import { z } from 'zod';

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8).max(256);

export const registerSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email,
  password,
});

export const emailPasswordSchema = z.object({ email, password });
export const verifySignupSchema = z.object({
  email,
  code: z.string().trim().min(4).max(12),
});
export const resetPasswordSchema = z.object({
  email,
  code: z.string().trim().min(4).max(12),
  newPassword: password,
});
export const emailSchema = z.object({ email });
export const profileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    phoneNumber: z.string().trim().max(30).optional(),
  })
  .strict();

export const roomSchema = z.object({
  roomId: z.string().trim().regex(/^[a-z0-9-]{2,80}$/).optional(),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(180).optional(),
  description: z.string().trim().min(10).max(4000),
  pricePerNight: z.number().finite().positive().max(100000),
  maxOccupancy: z.number().int().min(1).max(12),
  bedType: z.string().trim().min(2).max(80),
  numberOfBeds: z.number().int().min(1).max(10),
  roomSizeSqFt: z.number().finite().positive().max(100000),
  roomSizeLabel: z.string().trim().max(80).optional(),
  floor: z.string().trim().max(100).optional(),
  view: z.string().trim().max(120).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  features: z.array(z.string().trim().min(1).max(180)).max(40).default([]),
  featured: z.boolean().default(false),
});

export const bookingSchema = z.object({
  roomId: z.string().trim().min(2).max(80),
  checkIn: z.string(),
  checkOut: z.string(),
  guests: z.coerce.number().int().min(1).max(12),
});

export const availabilityQuerySchema = z.object({
  checkIn: z.string(),
  checkOut: z.string(),
  guests: z.coerce.number().int().min(1).max(12).optional(),
});

const amenityList = z.preprocess(
  (value) => (value === undefined ? [] : Array.isArray(value) ? value : [value]),
  z.array(z.string().trim().min(1).max(80)).max(30)
);

export const roomListQuerySchema = z
  .object({
    category: z.string().trim().max(80).optional(),
    guests: z.coerce.number().int().min(1).max(12).optional(),
    maxPrice: z.coerce.number().finite().positive().max(100000).optional(),
    bedType: z.string().trim().max(80).optional(),
    amenities: amenityList,
    sortBy: z.enum(['featured', 'price-asc', 'price-desc', 'size-desc']).optional(),
    checkIn: z.string().optional(),
    checkOut: z.string().optional(),
  })
  .refine((value) => Boolean(value.checkIn) === Boolean(value.checkOut), {
    message: 'Provide both checkIn and checkOut to filter by availability.',
    path: ['checkOut'],
  });
