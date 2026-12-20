export const labels = {
  div: 'Division', range: 'Range', round: 'Round', beat: 'Beat', village: 'Village',
  surveyno: 'Survey Number', logType: 'Log Type', logSubType: 'Log Subtype',
  desc: 'Description', lat: 'Latitude', long: 'Longitude', photo: 'Photo URL',
}
export const sections = [
  ['Administrative Area', ['div', 'range', 'round', 'beat']],
  ['Survey Information', ['village', 'surveyno']],
  ['Field Observation', ['logType', 'logSubType', 'desc']],
  ['Location and Evidence', ['lat', 'long', 'photo']],
]
export const required = new Set(['div', 'range', 'round', 'beat', 'logType', 'desc'])
export const limits = {
  div: 150, range: 150, round: 150, beat: 150, village: 150, surveyno: 100,
  logType: 100, logSubType: 100, desc: 2000, photo: 2048,
}
export const bounds = { lat: 90, long: 180 }
export const textFilters = ['div', 'range', 'logType', 'round', 'beat', 'village', 'surveyno', 'logSubType']

export function logLabel(log) {
  return [log.logType, log.village || log.beat, log.surveyno && 'Survey ' + log.surveyno, log.id.slice(-8)]
    .filter(Boolean).join(' · ')
}

export function validPhoto(value) {
  const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1]
  if (!authority || authority.includes('@') || /[\s\\\u0000-\u001f\u007f]/u.test(value) || value.length > 2048) return false
  try {
    const url = new URL(value)
    return Boolean(url.hostname) && !url.username && !url.password
  } catch {
    return false
  }
}

export function draftFor(log) {
  return Object.fromEntries(Object.keys(labels).map(key => [key, String(log?.[key] ?? '')]))
}

export function logInput(values, original) {
  const changes = {}
  const errors = {}
  for (const [key, limit] of Object.entries(limits)) {
    const text = values[key].trim()
    if (!text && required.has(key)) errors[key] = 'Enter a ' + labels[key].toLowerCase() + '.'
    else if (text.length > limit) errors[key] = 'Use at most ' + limit + ' characters.'
    else if (key === 'photo' && text && !validPhoto(text)) {
      errors.photo = 'Enter a valid HTTP or HTTPS photo URL without embedded credentials.'
    }
    if (!original || (values[key] !== original[key] && text !== original[key])) changes[key] = text
  }

  const pair = {}
  for (const [key, bound] of Object.entries(bounds)) {
    const text = values[key].trim()
    pair[key] = text === '' ? '' : Number(text)
    if (text && (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(pair[key]))) {
      errors[key] = 'Enter a finite decimal number.'
    } else if (Math.abs(pair[key]) > bound) {
      errors[key] = labels[key] + ' must be between -' + bound + ' and ' + bound + '.'
    }
  }
  if ((pair.lat === '') !== (pair.long === '')) {
    errors[pair.lat === '' ? 'lat' : 'long'] = 'Enter both latitude and longitude or clear both.'
  }
  // A partial coordinate PUT is invalid, even when just one value changed.
  if (!original || pair.lat !== original.lat || pair.long !== original.long) Object.assign(changes, pair)
  return { errors, changes }
}
