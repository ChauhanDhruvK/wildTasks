export default function Card({ as: Component = 'div', className = '', ...props }) {
  return <Component className={`panel ${className}`} {...props} />
}
