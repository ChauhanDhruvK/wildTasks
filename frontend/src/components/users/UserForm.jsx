import { useEffect, useRef, useState } from 'react'
import { userTypes } from '../../config/statusConfig'
import Button from '../ui/Button'
import Input from '../ui/Input'
import Select from '../ui/Select'
import { userInput } from './userFields'

export default function UserForm({ original, saving, blocked, failure, feedback, onSave, onCancel }) {
  const [values, setValues] = useState(() => original
    ? { email: original.email, mobile: original.mobile, type: original.type, isActive: original.isActive }
    : { email: '', mobile: '', type: 'user', isActive: false })
  const [errors, setErrors] = useState({})
  const form = useRef(null)
  const { changes, errors: validation } = userInput(values, original)
  const unchanged = !Object.keys(changes).length

  useEffect(() => { form.current.elements.namedItem('email').focus() }, [])

  function showErrors(next) {
    setErrors(next)
    const first = Object.keys(next)[0]
    if (first) form.current.elements.namedItem(first)?.focus()
  }

  useEffect(() => {
    if (failure?.code === 'DUPLICATE_EMAIL') {
      showErrors({ email: failure.message })
    } else if (failure?.code === 'VALIDATION_ERROR') {
      showErrors(Object.fromEntries(failure.errors.map(({ field, message }) => [field, message])))
    }
  }, [failure])

  function field(key) {
    return {
      name: key, required: true, value: values[key],
      error: errors[key] && <span role="alert">{errors[key]}</span>,
      onChange: event => {
        setValues({ ...values, [key]: event.target.value })
        if (errors[key]) setErrors({ ...errors, [key]: undefined })
      },
    }
  }

  function submit(event) {
    event.preventDefault()
    if (saving || blocked || unchanged) return
    showErrors(validation)
    if (!Object.keys(validation).length) onSave(changes)
  }

  return (
    <form ref={form} noValidate autoComplete="off" onSubmit={submit}>
      <fieldset disabled={saving || blocked} className="user-fields grid min-w-0 gap-4">
        <Input label="Email Address" type="email" autoCapitalize="none" spellCheck={false}
          placeholder="name@example.com" {...field('email')} />
        <Input label="Mobile Number" type="tel" inputMode="tel"
          hint="10 digits starting with 6–9, or + and 8–15 digits." {...field('mobile')} />
        <Select label="User Type" hint="Admins can manage all records and accounts." {...field('type')}>
          {userTypes.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input type="checkbox" checked={values.isActive} onChange={event => setValues({ ...values, isActive: event.target.checked })} />
          Active account
        </label>
        <p className="text-sm text-muted">Enable sign-in only after verifying this person's identity and role.</p>
      </fieldset>
      {feedback && <div className="mt-4">{feedback}</div>}
      <div className="user-dialog-actions">
        <Button variant="secondary" disabled={saving} onClick={onCancel}>{blocked ? 'Close' : 'Cancel'}</Button>
        <Button type="submit" loading={saving} disabled={blocked || unchanged}>
          {original ? 'Save Changes' : 'Create User'}
        </Button>
      </div>
    </form>
  )
}
