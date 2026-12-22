const { z } = require('zod');
const listQuery = require('./listQuery');

const uuid = z.uuid({ error: 'Use a valid field log UUID.' });
const location = z.string().trim().min(1).max(150);
const optionalText = z.string().trim().max(100);

// Require an explicit web authority. URL parsing alone accepts backslashes,
// empty userinfo and some inputs with a missing host separator.
function isPhotoReference(value) {
  if (value === '') return true;
  if (/[\s\\\u0000-\u001f\u007f]/u.test(value)) return false;
  const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1];
  if (!authority || authority.includes('@') || !URL.canParse(value)) return false;
  const url = new URL(value);
  return Boolean(url.hostname) && !url.username && !url.password;
}

const coordinate = (bound) => z.union([z.number().min(-bound).max(bound), z.literal('')]);
const fields = {
  div: location,
  range: location,
  round: location,
  beat: location,
  village: z.string().trim().max(150),
  surveyno: optionalText,
  logType: z.string().trim().min(1).max(100),
  logSubType: optionalText,
  desc: z.string().trim().min(1).max(2000),
  lat: coordinate(90),
  long: coordinate(180),
  photo: z.string().trim().max(2048).refine(isPhotoReference,
    'Use an HTTP or HTTPS photo URL without embedded credentials.'),
};

function paired({ lat, long }) {
  if (lat === undefined || long === undefined) return lat === long;
  return (lat === '') === (long === '');
}
const pairError = {
  path: ['lat'], message: 'Supply lat and long together as numbers or clear both with empty strings.',
};

// Check presence before applying defaults so even a single empty value fails.
const createLogSchema = z.strictObject(fields).partial({
  village: true, surveyno: true, logSubType: true, lat: true, long: true, photo: true,
}).refine(paired, pairError).transform((data) => ({
  village: '', surveyno: '', logSubType: '', lat: '', long: '', photo: '', ...data,
}));
const updateLogSchema = z.strictObject(fields).partial()
  .refine((patch) => Object.values(patch).some((value) => value !== undefined),
    'Supply at least one field to update.')
  .refine(paired, pairError);
const recordSchema = z.strictObject({ id: uuid, ...fields, createdBy: uuid.optional(), createdAt: z.iso.datetime().optional(), updatedAt: z.iso.datetime().optional() }).refine(paired, pairError);
const logIdSchema = z.strictObject({ id: uuid });

const textFilters = ['div', 'range', 'round', 'beat', 'village', 'surveyno', 'logType', 'logSubType'];
// The service also validates direct calls and already parsed middleware results.
const flag = z.union([z.boolean(), z.enum(['true', 'false']).transform((value) => value === 'true')]);
const listLogsSchema = z.strictObject({
  ...listQuery,
  ...Object.fromEntries(textFilters.map((key) => [key, fields[key].optional()])),
  hasLocation: flag.optional(),
  hasPhoto: flag.optional(),
  sortBy: z.enum([...textFilters, 'lat', 'long']).default('logType'),
});

module.exports = { createLogSchema, updateLogSchema, recordSchema, logIdSchema, listLogsSchema, textFilters };
