import { expect, it } from 'vitest'
import { draftFor, limits, logInput, validPhoto } from '../src/components/logs/logFields'
import { log } from './logFixture'

const validate = patch => logInput({ ...draftFor(log), ...patch })

it('requires only the six mandatory fields and trims whitespace', () => {
  const blank = draftFor()
  expect(Object.keys(logInput(blank).errors)).toEqual(['div', 'range', 'round', 'beat', 'logType', 'desc'])
  expect(validate({ div: '   ' }).errors.div).toBeTruthy()
  expect(validate({ range: ' East ', desc: ' note ' }).changes).toMatchObject({ range: 'East', desc: 'note' })
  expect(validate({ village: '', surveyno: '', logSubType: '', lat: '', long: '', photo: '' }).errors).toEqual({})
})

it('enforces all text limits after trimming', () => {
  for (const [key, limit] of Object.entries(limits)) {
    const prefix = key === 'photo' ? 'https://example.com/' : ''
    const text = prefix.padEnd(limit, 'a')
    expect(validate({ [key]: ' ' + text + ' ' }).errors).toEqual({})
    expect(validate({ [key]: text + 'x' }).errors[key]).toBeTruthy()
  }
})

it.each(['0012', '00047', '12/1', '42-A'])('keeps survey %s as text and excludes IDs', value => {
  const { changes } = validate({ surveyno: value, id: log.id })
  expect(changes.surveyno).toBe(value)
  expect(changes).not.toHaveProperty('id')
})

it.each([[0, 0], [90, -180], [-90, 180], [-15.51, 120.123456789], [23.0225, 72.5714], ['', '']])(
  'serializes the coordinate pair %s, %s', (lat, long) => {
    const result = validate({ lat: String(lat), long: String(long) })
    expect(result.errors).toEqual({})
    expect(result.changes).toMatchObject({ lat, long })
  })

it.each([['-91','0'], ['0','181'], ['90.1','0'], ['0','-181'], ['','1'], ['0',''], ['NaN','1'],
  ['2','Infinity'], ['0x10','0'], ['1e400','2'], ['2x','3']])('rejects invalid pair %s, %s', (lat, long) => {
  expect(Object.keys(validate({ lat, long }).errors).length).toBeGreaterThan(0)
})

it.each(['https://example.com/a.jpg','http://example.com/a?b=@c'])('accepts web reference %s', url => {
  expect(validPhoto(url)).toBe(true)
})
it.each(['javascript:void(0)', 'file:///tmp/test', 'data:image/png,abc', 'http://@example.com',
  'https://user:pass@example.com', 'https://user@example.com', 'https:///bad', 'https://a b', 'http:\\\\example.com', 'invalid'])(
  'rejects unsupported or malformed URL %s', url => expect(validate({ photo: url }).errors.photo).toBeTruthy())
