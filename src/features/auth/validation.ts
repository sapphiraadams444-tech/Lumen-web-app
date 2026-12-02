/** Returns an error key (resolved through t() as auth.errors.<key>) or null. */
export type AuthErrorKey = 'nameRequired' | 'emailRequired' | 'emailInvalid' | 'passwordRequired' | 'passwordShort';

export function validateName(v: string): AuthErrorKey | null {
  return v.trim().length === 0 ? 'nameRequired' : null;
}

export function validateEmail(v: string): AuthErrorKey | null {
  const value = v.trim();
  if (!value) return 'emailRequired';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : 'emailInvalid';
}

export function validatePassword(v: string, { minLength = 0 } = {}): AuthErrorKey | null {
  if (!v) return 'passwordRequired';
  return v.length < minLength ? 'passwordShort' : null;
}
