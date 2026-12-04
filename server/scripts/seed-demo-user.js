import { randomUUID } from 'node:crypto';
import { createRepository } from '../src/repositories/index.js';
import { normalizeEmail } from '../src/services/auth-service.js';
import { hashPassword } from '../src/services/password-service.js';

const email = normalizeEmail(process.env.DEMO_USER_EMAIL || 'demo.guest@hotel-elara.test');
const password = process.env.DEMO_USER_PASSWORD || 'DemoGuest123!';
const firstName = process.env.DEMO_USER_FIRST_NAME || 'Demo';
const lastName = process.env.DEMO_USER_LAST_NAME || 'Guest';
const repository = createRepository();

if (await repository.getUserByEmail(email)) {
  console.info(`Demo user already exists: ${email}`);
  process.exit(0);
}

const now = new Date().toISOString();
await repository.createUser({
  userId: `demo-${randomUUID()}`,
  firstName,
  lastName,
  email,
  normalizedEmail: email,
  phoneNumber: '',
  normalizedPhoneNumber: '',
  passwordHash: await hashPassword(password),
  role: 'GUEST',
  emailVerified: true,
  phoneVerified: false,
  accountStatus: 'ACTIVE',
  authVersion: 0,
  failedLoginAttempts: 0,
  createdAt: now,
  updatedAt: now,
  lastLoginAt: null,
});

console.info('Demo guest user created.');
console.info(`Email: ${email}`);
console.info(`Password: ${password}`);
