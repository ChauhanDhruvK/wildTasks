import { useEffect, useRef, useState } from 'react'
import { projectStatuses } from '../../config/statusConfig'
import Input from '../ui/Input'
import Select from '../ui/Select'
import Button from '../ui/Button'
import { projectInput } from './projectFields'

export default function ProjectForm({ original, saving, blocked, feedback, serverErrors, onSave, onCancel }) {
  const [values, setValues] = useState({
    projectName: original?.projectName ?? '', status: original?.status ?? 'Yet to start',
    startDate: original?.startDate ?? '', endDate: original?.endDate ?? '',
  })
  const [errors, setErrors] = useState({})
  const form = useRef(null)
  const name = useRef(null)
  const { changes, errors: validation } = projectInput(values, original)
  const unchanged = !Object.keys(changes).length

  useEffect(() => { name.current.focus() }, [])
  useEffect(() => {
    if (serverErrors?.length) {
      setErrors(Object.fromEntries(serverErrors.map(item => [item.field, item.message])))
    }
  }, [serverErrors])

  function field(key) {
    return {
      required: true, name: key, value: values[key], error: errors[key],
      onChange: event => {
        setValues({ ...values, [key]: event.target.value })
        setErrors({ ...errors, [key]: undefined, ...(key === 'startDate' && { endDate: undefined }) })
      },
    }
  }

  function submit(event) {
    event.preventDefault()
    if (saving || blocked || unchanged) return
    setErrors(validation)
    const [first] = Object.keys(validation)
    if (first) {
      form.current.elements.namedItem(first)?.focus()
      return
    }
    onSave(changes)
  }

  return (
    <form ref={form} onSubmit={submit} noValidate>
      <fieldset className="project-fields" disabled={saving || blocked}>
        <Input ref={name} label="Project Name" placeholder="Enter project name" {...field('projectName')} />
        <Select label="Status" {...field('status')}>
          {projectStatuses.map(status => <option key={status}>{status}</option>)}
        </Select>
        <div className="grid gap-4 min-[480px]:grid-cols-2">
          <Input type="date" label="Start Date" {...field('startDate')} />
          <Input type="date" label="End Date" {...field('endDate')} />
        </div>
      </fieldset>
      {feedback && <div className="mt-4">{feedback}</div>}
      <div className="project-dialog-actions">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>{blocked ? 'Close' : 'Cancel'}</Button>
        <Button type="submit" loading={saving} disabled={blocked || unchanged}>
          {original ? 'Save Changes' : 'Create Project'}
        </Button>
      </div>
    </form>
  )
}
