import { z } from "zod";
import {
  ADMIN_BOOKING_SORT_FIELDS,
  ADMIN_BOOKING_STATUSES,
  ADMIN_PAYMENT_STATUSES,
} from "../utils/admin-booking-query.js";

const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const password = z.string().max(128);

export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    email: email.optional(),
    phoneNumber: z.string().trim().min(8).max(30).optional(),
    primaryChannel: z.enum(["email", "sms"]).optional(),
    password,
  })
  .strict()
  .refine((value) => Boolean(value.email || value.phoneNumber), {
    message: "Provide an email address or mobile number.",
    path: ["email"],
  })
  .refine(
    (value) =>
      !value.primaryChannel ||
      (value.primaryChannel === "email"
        ? Boolean(value.email)
        : Boolean(value.phoneNumber)),
    {
      message: "The primary contact must be provided.",
      path: ["primaryChannel"],
    },
  );

export const emailPasswordSchema = z
  .object({
    email: email.optional(),
    identifier: z.string().trim().min(1).max(254).optional(),
    password,
  })
  .strict()
  .refine((value) => Boolean(value.email || value.identifier), {
    message: "Provide an email address or mobile number.",
    path: ["identifier"],
  });
export const loginOtpSendSchema = z
  .object({
    channel: z.enum(["email", "sms"]),
    contact: z.string().trim().min(1).max(254),
  })
  .strict();
export const loginOtpVerifySchema = loginOtpSendSchema.extend({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});
export const registrationOtpSchema = loginOtpVerifySchema;
export const verifyCodeSchema = z
  .object({
    email,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  })
  .strict();
export const resetPasswordSchema = z
  .object({
    email: email.optional(),
    channel: z.enum(["email", "sms"]).optional(),
    contact: z.string().trim().min(1).max(254).optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
    newPassword: password,
  })
  .strict()
  .refine((value) => Boolean(value.email || (value.channel && value.contact)), {
    message: "Provide the recovery email or channel and contact.",
    path: ["contact"],
  });
export const passwordResetStartSchema = z
  .object({
    email: email.optional(),
    channel: z.enum(["email", "sms"]).optional(),
    contact: z.string().trim().min(1).max(254).optional(),
  })
  .strict()
  .refine((value) => Boolean(value.email || (value.channel && value.contact)), {
    message: "Provide the recovery email or channel and contact.",
    path: ["contact"],
  });
export const emailSchema = z.object({ email });
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: password,
  })
  .strict();
export const bootstrapAdminSchema = z
  .object({
    email,
    token: z.string().min(32).max(512),
  })
  .strict();
export const userRoleSchema = z
  .object({
    role: z.enum(["GUEST", "ADMIN"]),
  })
  .strict();
export const userIdSchema = z.string().min(1).max(128);
export const verifyCodeOnlySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  })
  .strict();
export const testOtpSendSchema = z
  .object({
    phoneNumber: z.string().regex(/^[6-9]\d{9}$/),
  })
  .strict();
export const testOtpVerifySchema = z
  .object({
    phoneNumber: z.string().regex(/^[6-9]\d{9}$/),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  })
  .strict();
export const testEmailOtpSendSchema = z.object({ email }).strict();
export const testEmailOtpVerifySchema = testEmailOtpSendSchema
  .extend({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/),
  })
  .strict();
export const phoneChangeSchema = z
  .object({
    phoneNumber: z.string().trim().min(8).max(30),
    currentPassword: z.string().min(1).max(128),
  })
  .strict();
export const emailChangeSchema = z
  .object({
    email,
    currentPassword: z.string().min(1).max(128),
  })
  .strict();
export const profileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const contactInquirySchema = z
  .object({
    fullName: z.string().trim().min(1).max(120),
    email,
    phone: z.string().trim().max(30).optional().default(''),
    topic: z.enum([
      'Suite Reservation Inquiry',
      'Veranda Dining & Private Tables',
      'Botanical Spa Appointments',
      'Retreats & Atelier Gatherings',
    ]),
    message: z.string().trim().min(15).max(4000),
    website: z.string().trim().max(200).optional().default(''),
  })
  .strict();

export const roomSchema = z.object({
  roomId: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]{2,80}$/)
    .optional(),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(180).optional(),
  description: z.string().trim().min(10).max(4000),
  pricePerNight: z.number().finite().positive().max(200000),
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

const bookingRoomSelectionSchema = z
  .object({
    roomId: z.string().trim().min(2).max(80),
    quantity: z.coerce.number().int().min(1).max(1).optional(),
    adults: z.coerce.number().int().min(1).max(12).optional(),
    children: z.coerce.number().int().min(0).max(12).optional(),
    guests: z.coerce.number().int().min(1).max(12).optional(),
  })
  .strict();

export const bookingSchema = z
  .object({
    roomId: z.string().trim().min(2).max(80).optional(),
    rooms: z.array(bookingRoomSelectionSchema).min(1).max(6).optional(),
    checkIn: z.string(),
    checkOut: z.string(),
    guests: z.coerce.number().int().min(1).max(72).optional(),
    adults: z.coerce.number().int().min(1).max(72).optional(),
    children: z.coerce.number().int().min(0).max(72).optional(),
    promoCode: z.string().trim().max(40).optional(),
  })
  .strict()
  .refine((value) => Boolean(value.roomId || (value.rooms && value.rooms.length > 0)), {
    message: "Select at least one room.",
    path: ["roomId"],
  });

export const bookingQuoteSchema = bookingSchema;

export const bookingModifySchema = z
  .object({
    roomId: z.string().trim().min(2).max(80).optional(),
    rooms: z.array(bookingRoomSelectionSchema).min(1).max(6).optional(),
    checkIn: z.string().optional(),
    checkOut: z.string().optional(),
    guests: z.coerce.number().int().min(1).max(72).optional(),
    adults: z.coerce.number().int().min(1).max(72).optional(),
    children: z.coerce.number().int().min(0).max(72).optional(),
    promoCode: z.union([z.string().trim().max(40), z.null()]).optional(),
  })
  .strict();

export const paymentVerificationSchema = z.object({
  razorpay_order_id: z.string().trim().regex(/^order_[A-Za-z0-9]+$/).max(64),
  razorpay_payment_id: z.string().trim().regex(/^pay_[A-Za-z0-9]+$/).max(64),
  razorpay_signature: z.string().trim().regex(/^[A-Fa-f0-9]{64}$/),
}).strict();

export const adminTestPaymentOrderSchema = z.object({
  amount: z.number().int().min(1).max(Math.floor(Number.MAX_SAFE_INTEGER / 100)),
}).strict();

export const availabilityQuerySchema = z.object({
  checkIn: z.string(),
  checkOut: z.string(),
  guests: z.coerce.number().int().min(1).max(12).optional(),
});

const amenityList = z.preprocess(
  (value) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value],
  z.array(z.string().trim().min(1).max(80)).max(30),
);

export const roomListQuerySchema = z
  .object({
    category: z.string().trim().max(80).optional(),
    guests: z.coerce.number().int().min(1).max(12).optional(),
    maxPrice: z.coerce.number().finite().positive().max(200000).optional(),
    bedType: z.string().trim().max(80).optional(),
    amenities: amenityList,
    sortBy: z
      .enum(["featured", "price-asc", "price-desc", "size-desc"])
      .optional(),
    checkIn: z.string().optional(),
    checkOut: z.string().optional(),
  })
  .refine((value) => Boolean(value.checkIn) === Boolean(value.checkOut), {
    message: "Provide both checkIn and checkOut to filter by availability.",
    path: ["checkOut"],
  });

const calendarDateQuerySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }, "Expected a valid YYYY-MM-DD date.");

export const bookingIdSchema = z.string().trim().min(1).max(128);

export const adminCheckInSchema = z
  .object({
    earlyCheckInOverride: z.boolean().optional(),
    overrideReason: z.string().trim().max(500).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminCheckOutSchema = z
  .object({
    earlyCheckOutOverride: z.boolean().optional(),
    overrideReason: z.string().trim().max(500).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminCancelBookingSchema = z
  .object({
    reason: z.string().trim().min(1).max(500).optional(),
    allowCheckedInCancel: z.boolean().optional(),
  })
  .strict();

export const adminRefundSchema = z
  .object({
    amount: z.number().int().positive().max(100000000).optional(),
    reason: z.string().trim().min(3).max(500),
    idempotencyKey: z.string().trim().min(8).max(128),
  })
  .strict();

export const auditLogListQuerySchema = z
  .object({
    entityType: z.string().trim().max(40).optional(),
    entityId: z.string().trim().max(128).optional(),
    actorUserId: z.string().trim().max(128).optional(),
    action: z.string().trim().max(80).optional(),
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().trim().min(1).max(1024).optional(),
  })
  .strict();

export const adminOperationsHealthQuerySchema = z
  .object({
    refresh: z.enum(["true", "false"]).optional(),
  })
  .strict();

export const adminOperationsErrorsQuerySchema = z
  .object({
    windowMinutes: z.coerce.number().int().min(1).max(10080).optional(),
    errorCode: z.string().trim().min(1).max(64).optional(),
    route: z.string().trim().min(1).max(128).optional(),
    severity: z.enum(["critical", "warning", "info"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    offset: z.coerce.number().int().min(0).max(5000).optional(),
  })
  .strict();

export const adminFailedPaymentsQuerySchema = z
  .object({
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
    paymentStatus: z.enum(["FAILED", "EXPIRED", "CREATED", "PENDING"]).optional(),
    failureCode: z.string().trim().min(1).max(64).optional(),
    bookingStatus: z.string().trim().min(1).max(40).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    offset: z.coerce.number().int().min(0).max(5000).optional(),
  })
  .strict();

export const adminAvailabilityQuerySchema = z
  .object({
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
    roomId: z.string().trim().min(1).max(80).optional(),
    status: z.enum(["AVAILABLE", "HELD", "CONFIRMED", "CHECKED_IN", "RELEASED"]).optional(),
  })
  .strict();

export const adminDashboardQuerySchema = z
  .object({
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
  })
  .strict();

export const adminRevenueReportQuerySchema = z
  .object({
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
    roomId: z.string().trim().min(1).max(80).optional(),
    status: z.enum(ADMIN_BOOKING_STATUSES).optional(),
    paymentStatus: z.enum(ADMIN_PAYMENT_STATUSES).optional(),
    groupBy: z.enum(["day", "week", "month", "room", "category"]).optional(),
  })
  .strict();

export const adminGuestListQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    role: z.enum(["GUEST", "ADMIN"]).optional(),
    accountStatus: z
      .enum(["ACTIVE", "PENDING_VERIFICATION", "DISABLED", "SUSPENDED", "PASSWORD_RESET_REQUIRED"])
      .optional(),
    sortBy: z.enum(["createdAt", "name", "email"]).optional(),
    sortDirection: z.enum(["asc", "desc"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().trim().min(1).max(1024).optional(),
  })
  .strict();

export const adminGuestStatusSchema = z
  .object({
    accountStatus: z.enum(["ACTIVE", "SUSPENDED", "DISABLED"]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminBookingListQuerySchema = z
  .object({
    status: z.enum(ADMIN_BOOKING_STATUSES).optional(),
    paymentStatus: z.enum(ADMIN_PAYMENT_STATUSES).optional(),
    roomId: z.string().trim().min(1).max(80).optional(),
    userId: z.string().trim().min(1).max(128).optional(),
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
    checkInFrom: calendarDateQuerySchema.optional(),
    checkInTo: calendarDateQuerySchema.optional(),
    checkOutFrom: calendarDateQuerySchema.optional(),
    checkOutTo: calendarDateQuerySchema.optional(),
    createdFrom: calendarDateQuerySchema.optional(),
    createdTo: calendarDateQuerySchema.optional(),
    search: z.string().trim().max(200).optional(),
    sortBy: z.enum(ADMIN_BOOKING_SORT_FIELDS).optional(),
    sortDirection: z.enum(["asc", "desc"]).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().trim().min(1).max(1024).optional(),
  })
  .strict();

export * from './content-schemas.js';
