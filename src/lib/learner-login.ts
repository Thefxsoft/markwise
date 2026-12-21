import "server-only";
import bcrypt from "bcryptjs";

export const PIN_PATTERN = /^\d{6}$/;
export const USERNAME_PATTERN = /^[a-z0-9_.-]{3,24}$/;
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

// Child logins are Supabase users with an address nobody can receive mail at.
// The child never sees it; they sign in with a username and PIN.
export function learnerEmail(learnerId: string) {
  const domain = process.env.LEARNER_EMAIL_DOMAIN ?? "learners.markwise.invalid";
  return `${learnerId}@${domain}`;
}

export function hashPin(pin: string) {
  return bcrypt.hash(pin, 12);
}

// Compared against when a username is unknown, so the response takes the same time.
const DUMMY_HASH = "$2b$12$jodeq58myUyXa/vR/63cguJlnRXO6wjXm7JrGKgMGyZQuS8SPc2EO";

export function checkPin(pin: string, hash: string | null) {
  return bcrypt.compare(pin, hash ?? DUMMY_HASH);
}

// Easy-to-guess PINs a parent shouldn't pick.
export function isWeakPin(pin: string) {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  return ["123456", "654321", "012345", "123123", "121212", "112233"].includes(pin);
}
