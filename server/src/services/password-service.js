import { randomBytes } from 'node:crypto';
import { Algorithm, hash, verify } from '@node-rs/argon2';
import { environment } from '../config/environment.js';

const hashOptions = {
  algorithm: Algorithm.Argon2id,
  memoryCost: environment.auth.argon2.memoryCost,
  timeCost: environment.auth.argon2.timeCost,
  parallelism: environment.auth.argon2.parallelism,
  outputLen: 32,
};

const dummyHash = hash(randomBytes(32).toString('hex'), hashOptions);

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return false;
  }
  const characterClasses = [
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  return characterClasses.filter(Boolean).length >= 3;
}

export async function hashPassword(password) {
  if (!validatePassword(password)) {
    throw new TypeError('Password does not meet the password policy.');
  }
  return hash(password, hashOptions);
}

export async function verifyPassword(passwordHash, password) {
  const encodedHash = passwordHash || await dummyHash;
  const valid = await verify(encodedHash, password).catch((error) => {
    if (!passwordHash) return false;
    throw error;
  });
  return Boolean(passwordHash) && valid;
}
