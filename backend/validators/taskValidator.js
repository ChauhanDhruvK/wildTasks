const { z } = require('zod');
const listQuery = require('./listQuery');
const { tasks } = require('../database/schemas/sheetSchemas');

const { taskStatus, taskFreq, taskCompletedPercentage } = tasks.fields;
const date = z.iso.date({ error: 'Use a valid calendar date in YYYY-MM-DD format.' });
const uuid = z.uuid({ error: 'Use a valid UUID.' });
const assignments = z.array(uuid).max(100, 'Assign at most 100 users.').refine(
  (ids) => new Set(ids.map((id) => id.toLowerCase())).size === ids.length,
  'Assign each user only once.',
);
const percentage = z.int({ error: 'Use an integer percentage from 0 to 100.' })
  .min(taskCompletedPercentage.min).max(taskCompletedPercentage.max);

function option(field) {
  return z.string().trim().pipe(z.enum(field.options, {
    error: 'Choose one of ' + field.options.join(', ') + '.',
  }));
}

const fields = {
  taskName: z.string().trim().min(1, 'Enter a task name.').max(150),
  desc: z.string().trim().max(2000),
  taskType: z.string().trim().min(1, 'Enter a task type.').max(100),
  startDate: date,
  endDate: date,
  taskFreq: option(taskFreq),
  taskStatus: option(taskStatus),
  projectId: uuid,
  userIds: assignments,
  taskCompletedPercentage: percentage,
};

function orderedDates({ startDate, endDate }) {
  return endDate >= startDate;
}
const rangeError = { path: ['endDate'], message: 'endDate must be on or after startDate.' };
const taskDatesSchema = z.object({ startDate: date, endDate: date }).refine(orderedDates, rangeError);

// Preserve omission of the progress fields until the service resolves their interaction.
const createTaskSchema = z.strictObject({
  ...fields,
  desc: fields.desc.default(''),
  userIds: assignments.default([]),
  taskStatus: fields.taskStatus.optional(),
  taskCompletedPercentage: percentage.optional(),
}).refine(orderedDates, rangeError);

const updateTaskSchema = z.strictObject(fields).partial().refine(
  (patch) => Object.values(patch).some((value) => value !== undefined),
  'Supply at least one task field to update.',
);

const taskIdSchema = z.strictObject({ id: uuid });
const queryPercentage = z.preprocess(
  (value) => typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value,
  percentage,
);

const listTasksSchema = z.strictObject({
  ...listQuery,
  projectId: uuid.optional(),
  userId: uuid.optional(),
  taskStatus: fields.taskStatus.optional(),
  taskFreq: fields.taskFreq.optional(),
  taskType: z.string().trim().optional(),
  minPercentage: queryPercentage.optional(),
  maxPercentage: queryPercentage.optional(),
  sortBy: z.enum([
    'taskName', 'startDate', 'endDate', 'taskType', 'taskFreq', 'taskStatus', 'taskCompletedPercentage',
  ]).default('taskName'),
}).refine(
  ({ minPercentage, maxPercentage }) =>
    minPercentage === undefined || maxPercentage === undefined || minPercentage <= maxPercentage,
  { path: ['maxPercentage'], message: 'maxPercentage must be at least minPercentage.' },
);

module.exports = {
  createTaskSchema, updateTaskSchema, taskDatesSchema, taskIdSchema, listTasksSchema,
  assignments, percentage,
};
