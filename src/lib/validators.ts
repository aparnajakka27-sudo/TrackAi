import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@shared/constants';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface PasswordValidationResult extends ValidationResult {
  checks: {
    minLength: boolean;
    hasLetter: boolean;
    hasNumber: boolean;
  };
}

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Validates and trims email addresses, rejecting empty inputs, missing '@',
 * invalid domains, consecutive dots, or missing top-level domains.
 */
export function validateEmailAddress(raw: string): ValidationResult & { trimmed: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: 'Please enter your email address.' };
  }
  if (!trimmed.includes('@')) {
    return { valid: false, trimmed, error: 'Email address must include an "@" symbol.' };
  }
  const parts = trimmed.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, trimmed, error: 'Please enter a valid email domain.' };
  }
  if (trimmed.includes('..') || !STRICT_EMAIL_REGEX.test(trimmed)) {
    return {
      valid: false,
      trimmed,
      error: 'Please enter a valid email address (for example, alex@university.edu).',
    };
  }
  const domainParts = parts[1].split('.');
  const tld = domainParts[domainParts.length - 1] ?? '';
  if (tld.length < 2) {
    return {
      valid: false,
      trimmed,
      error: 'Email domain must end with a valid top-level domain (e.g., .edu or .com).',
    };
  }
  return { valid: true, trimmed };
}

/**
 * Evaluates signup/recovery password requirements without logging or exposing values.
 */
export function validatePasswordStrength(password: string): PasswordValidationResult {
  const minLength = password.length >= 8;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);

  if (!password) {
    return {
      valid: false,
      checks: { minLength, hasLetter, hasNumber },
      error: 'Please enter a password.',
    };
  }
  if (!minLength) {
    return {
      valid: false,
      checks: { minLength, hasLetter, hasNumber },
      error: 'Password must be at least 8 characters long.',
    };
  }
  if (!hasLetter || !hasNumber) {
    return {
      valid: false,
      checks: { minLength, hasLetter, hasNumber },
      error: 'Use a stronger password with at least one letter and one number.',
    };
  }
  return {
    valid: true,
    checks: { minLength, hasLetter, hasNumber },
  };
}

export function validateFullName(name: string): ValidationResult {
  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  return { valid: true };
}

export function validateImageFileClient(file: {
  type: string;
  size: number;
  name?: string;
}): ValidationResult {
  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]
    )
  ) {
    return {
      valid: false,
      error: 'Unsupported image format. Only JPEG, PNG, and WebP photos are allowed.',
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the maximum 5 MB file size limit.',
    };
  }
  return { valid: true };
}

export function validateReportDate(dateStr: string): ValidationResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { valid: false, error: 'Please choose a valid date in YYYY-MM-DD format.' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return { valid: false, error: 'That calendar date does not exist.' };
  }
  // Allow up to UTC tomorrow to accommodate east-of-UTC local timezones
  const maxAllowed = Date.now() + 24 * 60 * 60 * 1000;
  if (parsed.getTime() > maxAllowed) {
    return { valid: false, error: 'Date cannot be in the future.' };
  }
  return { valid: true };
}

/**
 * Normalizes Supabase Auth & network error messages into clear, safe user feedback.
 */
export function formatAuthErrorMessage(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message ?? '')
        : '';
  const lower = raw.toLowerCase();

  if (!raw || lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Network connection failed while contacting authentication service. Please check your connection and try again.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Double-check your credentials or reset your password.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Your email address is not verified yet. Check your inbox or resend the verification email below.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (lower.includes('otp_expired') || lower.includes('token has expired') || lower.includes('expired')) {
    return 'This verification or recovery link has expired or was already used. Request a fresh link to continue.';
  }
  if (lower.includes('auth session missing')) {
    return 'Your verification or recovery session is missing or expired. Please request a new link.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many authentication attempts. Please wait a minute before trying again.';
  }
  return raw;
}
