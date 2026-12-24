import { sanitizeEmail, sanitizeString } from '../utils/sanitize.js';

export function validateEmail(email) {
  return /^\S+@\S+\.\S+$/.test(email);
}

export function validateRegisterBody(body) {
  const name = sanitizeString(body?.name, 100);
  const email = sanitizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';
  const phone = sanitizeString(body?.phone, 25);
  const country = sanitizeString(body?.country || 'India', 80);

  if (name.length < 2) return { error: 'Name must be at least 2 characters long.' };
  if (!validateEmail(email)) return { error: 'Please provide a valid email address.' };
  if (password.length < 8) return { error: 'Password must be at least 8 characters long.' };

  return { data: { name, email, password, phone, country } };
}

export function validateLoginBody(body) {
  const rawIdentifier = body?.username ?? body?.email ?? '';
  const identifier = sanitizeString(String(rawIdentifier), 180);
  const email = sanitizeEmail(String(body?.email ?? rawIdentifier));
  const password = typeof body?.password === 'string' ? body.password : '';
  const isAdminPortal = body?.portal === 'admin';

  if (isAdminPortal) {
    if (identifier.length < 2) return { error: 'Please enter your Admin username.' };
  } else {
    if (!validateEmail(email)) return { error: 'Please provide a valid email address.' };
  }
  if (!password) return { error: 'Password is required.' };

  return { data: { email, username: identifier, password } };
}

export function validatePasswordChange(body) {
  const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

  if (!currentPassword) return { error: 'Current password is required.' };
  if (newPassword.length < 8) return { error: 'New password must be at least 8 characters long.' };
  if (newPassword === currentPassword) return { error: 'New password must be different from your current password.' };

  return { data: { currentPassword, newPassword } };
}
