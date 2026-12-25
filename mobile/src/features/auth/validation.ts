export type Mode = 'login' | 'register';
export type Fields = { name: string; email: string; password: string; confirm: string };
export type Errors = Partial<Record<keyof Fields | 'terms', string>>;

export function validate(mode: Mode, fields: Fields, accepted: boolean): Errors {
  const errors: Errors = {};
  const email = fields.email.trim();
  if (mode === 'register' && !fields.name.trim()) errors.name = 'Enter your full name.';
  if (!email) errors.email = 'Enter your email address.';
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (!fields.password.trim()) errors.password = 'Enter a password.';
  if (mode === 'register') {
    if (!fields.confirm) errors.confirm = 'Confirm your password.';
    else if (fields.password !== fields.confirm) errors.confirm = 'Passwords do not match.';
    if (!accepted) errors.terms = 'Check the preview acknowledgement.';
  }
  return errors;
}
