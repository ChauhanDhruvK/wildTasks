import { useEffect, useRef, useState } from 'react'
import { LocateFixed } from 'lucide-react'
import Button from '../ui/Button'
import Input from '../ui/Input'
import Textarea from '../ui/Textarea'
import { sections, labels, draftFor, required, logInput } from './logFields'

export default function LogForm({ original, saving, blocked, failure, feedback, onSave, onCancel }) {
  const [values, setValues] = useState(() => draftFor(original))
  const [errors, setErrors] = useState({})
  const [locating, setLocating] = useState(false)
  const [hint, setHint] = useState('')
  const form = useRef(null)
  const { errors: validation, changes } = logInput(values, original)
  const unchanged = !Object.keys(changes).length

  function report(messages) {
    setErrors(messages)
    const key = Object.keys(messages)[0]
    form.current.elements.namedItem(key)?.focus()
  }

  useEffect(() => { form.current.elements.namedItem('div').focus() }, [])
  useEffect(() => {
    if (failure?.code === 'VALIDATION_ERROR') {
      report(Object.fromEntries(failure.errors.map(({ field, message }) => [field, message])))
    }
  }, [failure])

  function change(key, value) {
    const location = key === 'lat' || key === 'long'
    if (location) setHint('')
    setValues(current => ({ ...current, [key]: value }))
    setErrors(current => ({ ...current, ...(location ? { lat: '', long: '' } : { [key]: '' }) }))
  }

  function capture() {
    if (!window.isSecureContext) return setHint('Location requires HTTPS or localhost. Enter coordinates manually.')
    if (!navigator.geolocation) return setHint('This browser cannot capture location. Enter coordinates manually.')
    setLocating(true)
    setHint('Checking location…')
    function unavailable(error) {
      setLocating(false)
      const reason = { 1: 'Permission denied.', 3: 'Location request timed out.' }[error.code] || 'Location unavailable.'
      setHint(reason + ' Enter coordinates manually.')
    }
    try {
      navigator.geolocation.getCurrentPosition(({ coords }) => {
        setLocating(false)
        change('lat', String(coords.latitude))
        change('long', String(coords.longitude))
        setHint('Location added to this draft. Review before saving.')
      }, unavailable, { timeout: 10000 })
    } catch {
      unavailable({})
    }
  }

  function submit(event) {
    event.preventDefault()
    if (saving || locating || blocked || unchanged) return
    if (Object.keys(validation).length) return report(validation)
    onSave(changes)
  }

  return (
    <form ref={form} noValidate autoComplete="off" onSubmit={submit}>
      <p className="mb-4 text-sm text-muted">Fields marked * are required.</p>
      {sections.map(([title, keys]) => (
        <fieldset key={title} disabled={saving || blocked} className="log-section">
          <legend>{title}</legend>
          {title === 'Location and Evidence' && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={capture} disabled={locating}>
                <LocateFixed size={16} aria-hidden="true" />Use Current Location
              </Button>
              <span className="text-sm text-muted" role="status">{hint || 'Optional. Enter both coordinates or leave both blank.'}</span>
            </div>
          )}
          <div className="log-grid">
            {keys.map(key => {
              const Control = key === 'desc' ? Textarea : Input
              const coordinate = key === 'lat' || key === 'long'
              return (
                <div key={key} className={['desc', 'photo'].includes(key) ? 'col-span-full' : ''}>
                  <Control name={key} value={values[key]} required={required.has(key)}
                    label={<>{labels[key]}{required.has(key) && <span aria-hidden="true"> *</span>}</>}
                    aria-label={labels[key]} disabled={coordinate && locating}
                    inputMode={coordinate ? 'decimal' : key === 'photo' ? 'url' : undefined}
                    placeholder={key === 'photo' ? 'https://example.com/photo.jpg' : undefined}
                    error={errors[key] && <span role="alert">{errors[key]}</span>}
                    onChange={event => change(key, event.target.value)} />
                </div>
              )
            })}
          </div>
        </fieldset>
      ))}
      {feedback}
      <div className="log-buttons">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>{blocked ? 'Close' : 'Cancel'}</Button>
        <Button type="submit" loading={saving} disabled={blocked || locating || unchanged}>
          {original ? 'Save Changes' : 'Create Field Log'}
        </Button>
      </div>
    </form>
  )
}
