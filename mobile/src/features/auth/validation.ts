export type Mode = 'login' | 'register';
export type Fields = { name: string; email: string; password: string; confirm: string };
export type Errors = Partial<Record<keyof Fields | 'terms', string>>;

export function validate(mode: Mode, fields: Fields, accepted: boolean, live = false): Errors {
  const errors: Errors = {};
  const email = fields.email.trim();
  if (mode === 'register' && !fields.name.trim()) errors.name = 'Enter your full name.';
  if (!email) errors.email = 'Enter your email address.';
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!fields.password.trim()) errors.password = 'Enter a password.';
  if (mode === 'register') {
    if (live && fields.name.trim().length > 150) errors.name = 'Use at most 150 characters.';
    if (live && fields.password && !strong(fields.password)) errors.password = passwordHint;
    if (!fields.confirm) errors.confirm = 'Confirm your password.';
    else if (fields.password !== fields.confirm) errors.confirm = 'Passwords do not match.';
    if (!accepted) errors.terms = live ? 'Acknowledge the terms and privacy policy.' : 'Check the preview acknowledgement.';
  }
  return errors;
}

export const passwordHint = 'Use 15–128 characters with at least six different characters.';
export function strong(value: string) {
  return [...value].length >= 15 && value.length <= 128 && new Set(value).size >= 6;
}
