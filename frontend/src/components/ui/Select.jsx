import Field from './Field'

export default function Select({ children, ...props }) {
  return <Field as="select" {...props}>{children}</Field>
}
