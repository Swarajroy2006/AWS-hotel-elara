import { randomUUID } from "node:crypto";
import { environment } from "../src/config/environment.js";
import { createRepository } from "../src/repositories/index.js";
import { normalizeEmail } from "../src/services/auth-service.js";
import { hashPassword } from "../src/services/password-service.js";

const emailInput = process.env.ADMIN_EMAIL?.trim();
const password = process.env.ADMIN_PASSWORD;
const confirmationEmail = process.env.ADMIN_BOOTSTRAP_CONFIRM_EMAIL?.trim();
const confirmationTable = process.env.ADMIN_BOOTSTRAP_CONFIRM_TABLE?.trim();

if (!emailInput || !password) {
  throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set.");
}

const email = normalizeEmail(emailInput);
if (
  environment.dataStore !== "dynamodb" ||
  process.env.DATA_STORE?.trim().toLowerCase() !== "dynamodb"
) {
  throw new Error(
    "Set DATA_STORE=dynamodb explicitly to bootstrap an administrator.",
  );
}
if (confirmationEmail !== email) {
  throw new Error(
    "Set ADMIN_BOOTSTRAP_CONFIRM_EMAIL to the exact administrator email to continue.",
  );
}
if (confirmationTable !== environment.dynamodb.tableName) {
  throw new Error(
    "Set ADMIN_BOOTSTRAP_CONFIRM_TABLE to the exact DynamoDB table name to continue.",
  );
}

const repository = createRepository();
if (await repository.getUserByEmail(email)) {
  throw new Error(
    `An account already exists for ${email}; no changes were made.`,
  );
}

const now = new Date().toISOString();
await repository.createUser({
  userId: `admin-${randomUUID()}`,
  firstName: process.env.ADMIN_FIRST_NAME?.trim() || "Admin",
  lastName: process.env.ADMIN_LAST_NAME?.trim() || "User",
  email,
  normalizedEmail: email,
  phoneNumber: "",
  normalizedPhoneNumber: "",
  passwordHash: await hashPassword(password),
  role: "ADMIN",
  emailVerified: true,
  phoneVerified: false,
  accountStatus: "ACTIVE",
  authVersion: 0,
  failedLoginAttempts: 0,
  createdAt: now,
  updatedAt: now,
  lastLoginAt: null,
});

console.info(
  `Administrator account created for ${email} in ${environment.dynamodb.tableName} (${environment.aws.region}).`,
);
