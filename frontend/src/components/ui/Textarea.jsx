import Field from './Field'

export default function Textarea(props) {
  return <Field as="textarea" rows={4} {...props} />
}
