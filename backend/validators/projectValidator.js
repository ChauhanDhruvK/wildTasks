const { z } = require('zod');
const listQuery = require('./listQuery');
const { projects } = require('../database/schemas/sheetSchemas');

const statuses = projects.fields.status.options;
const status = z.enum(statuses, {
  error: 'Choose one of ' + statuses.join(', ') + '.',
});
const date = z.iso.date({ error: 'Use a valid calendar date in YYYY-MM-DD format.' });
const fields = {
  projectName: z.string({ error: 'A project name is required.' }).trim()
    .min(1, 'Enter a nonblank project name.')
    .max(150, 'Use at most 150 characters for the project name.'),
  status,
  startDate: date,
  endDate: date,
};

// Lexical order is chronological for validated, fixed-width ISO calendar dates.
function orderedDates({ startDate, endDate }) {
  return endDate >= startDate;
}
const rangeError = { path: ['endDate'], message: 'endDate must be on or after startDate.' };

const createProjectSchema = z.strictObject({
  ...fields,
  status: status.default('Yet to start'),
}).refine(orderedDates, rangeError);

const updateProjectSchema = z.strictObject(fields).partial().refine(
  (patch) => Object.values(patch).some((value) => value !== undefined),
  'Supply at least one project field to update.',
);

// Validate only the merged dates. Preserve other stored values as read.
const projectDatesSchema = z.object({ startDate: date, endDate: date })
  .refine(orderedDates, rangeError);

const projectIdSchema = z.strictObject({
  id: z.uuid({ error: 'Use a valid project UUID.' }),
});

const listProjectsSchema = z.strictObject({
  ...listQuery,
  status: status.optional(),
  sortBy: z.enum(['projectName', 'status', 'startDate', 'endDate'], {
    error: 'Sort by projectName, status, startDate or endDate.',
  }).default('projectName'),
});

module.exports = {
  createProjectSchema, updateProjectSchema, projectDatesSchema, projectIdSchema, listProjectsSchema,
};
