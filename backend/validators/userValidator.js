const { z } = require('zod');
const listQuery = require('./listQuery');
const { users } = require('../database/schemas/sheetSchemas');

function normalizeEmail(value) {
  return value.trim().toLowerCase();
}

const type = z.enum(users.fields.type.options, { error: 'Choose user or admin.' });
const fields = {
  email: z.string({ error: 'An email address is required.' }).transform(normalizeEmail)
    .pipe(z.string().max(254, 'Use at most 254 characters for the email address.'))
    .pipe(z.email({ error: 'Enter a valid email address.' })),
  mobile: z.string({ error: 'A mobile number is required as a string.' }).trim()
    .regex(/^(?:[6-9]\d{9}|\+\d{8,15})$/, 'Use a 10-digit Indian mobile number or + followed by 8 to 15 digits.'),
  type,
  isActive: z.boolean().optional(),
};

const createUserSchema = z.strictObject({ ...fields, type: type.default('user'), isActive: z.boolean().default(false) });

const updateUserSchema = z.strictObject(fields).partial().refine(
  (patch) => Object.values(patch).some((value) => value !== undefined),
  'Supply at least one user field to update.',
);

const userIdSchema = z.strictObject({
  id: z.uuid({ error: 'Use a valid user UUID.' }),
});

const listUsersSchema = z.strictObject({
  ...listQuery,
  type: type.optional(),
  sortBy: z.enum(['email', 'mobile', 'type'], { error: 'Sort by email, mobile or type.' }).default('email'),
});

module.exports = { createUserSchema, updateUserSchema, userIdSchema, listUsersSchema, normalizeEmail };
