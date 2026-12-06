import { z } from "zod";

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

export const bookingSchema = z.object({
  roomId: z.string().trim().min(2).max(80),
  checkIn: z.string(),
  checkOut: z.string(),
  guests: z.coerce.number().int().min(1).max(12),
}).strict();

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

export const adminBookingListQuerySchema = z
  .object({
    status: z.enum(["CONFIRMED", "CANCELLED", "COMPLETED"]).optional(),
    from: calendarDateQuerySchema.optional(),
    to: calendarDateQuerySchema.optional(),
    search: z.string().trim().max(200).optional(),
  })
  .strict();
