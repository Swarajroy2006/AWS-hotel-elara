import { readFile } from 'node:fs/promises';
import { createRepository } from '../src/repositories/index.js';
import { emailSchema } from '../src/validators/schemas.js';
import { normalizePhone } from '../src/services/auth-service.js';

const filePath = process.argv[2];
if (!filePath) {
  throw new Error('Provide a JSON export path: node scripts/import-user-profiles.js <file>');
}

const profiles = JSON.parse(await readFile(filePath, 'utf8'));
if (!Array.isArray(profiles)) throw new TypeError('The profile export must contain a JSON array.');

const repository = createRepository();
let imported = 0;
let alreadyImported = 0;

for (const profile of profiles) {
  if (
    typeof profile.sub !== 'string' ||
    !profile.sub ||
    typeof profile.email !== 'string' ||
    !profile.email
  ) {
    throw new TypeError('Each profile must contain a non-empty sub and email.');
  }
  if (
    (profile.firstName !== undefined && typeof profile.firstName !== 'string') ||
    (profile.lastName !== undefined && typeof profile.lastName !== 'string') ||
    (profile.phoneNumber !== undefined && typeof profile.phoneNumber !== 'string')
  ) {
    throw new TypeError('Profile names and phone numbers must be strings when provided.');
  }

  const normalizedEmail = emailSchema.parse({ email: profile.email }).email;
  const existing = await repository.getUserById(profile.sub);
  if (existing) {
    if (
      existing.normalizedEmail === normalizedEmail &&
      existing.accountStatus === 'PASSWORD_RESET_REQUIRED'
    ) {
      alreadyImported += 1;
      continue;
    }
    throw new Error('A conflicting user record already exists; reconcile the profile export before retrying.');
  }

  const normalizedPhoneNumber = profile.phoneNumber
    ? normalizePhone(profile.phoneNumber)
    : '';
  const now = new Date().toISOString();
  await repository.createUser({
    userId: profile.sub,
    firstName: (profile.firstName || '').trim().slice(0, 80),
    lastName: (profile.lastName || '').trim().slice(0, 80),
    email: normalizedEmail,
    normalizedEmail,
    phoneNumber: normalizedPhoneNumber,
    normalizedPhoneNumber,
    passwordHash: null,
    role: 'GUEST',
    emailVerified: false,
    phoneVerified: false,
    accountStatus: 'PASSWORD_RESET_REQUIRED',
    authVersion: 0,
    failedLoginAttempts: 0,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
  });
  imported += 1;
}

console.info('User profile import complete.', { imported, alreadyImported });
