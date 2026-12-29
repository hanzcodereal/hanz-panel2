import { hashPassword } from './auth';
import { USERNAME_PATTERN } from './security';

export function parseLoginUsername(value: unknown): string {
  const username = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error('Username server tidak valid. Pakai 3-32 huruf, angka, titik, strip, atau garis bawah.');
  }
  return username;
}

export function parseLoginPassword(value: unknown): string {
  const password = typeof value === 'string' ? value : '';
  if (password.length < 6 || password.length > 128) {
    throw new Error('Password server harus 6-128 karakter.');
  }
  return hashPassword(password);
}
