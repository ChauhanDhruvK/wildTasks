export default function TaskProgress({ value }) {
  if (!Number.isInteger(value) || value < 0 || value > 100) return <span>Progress unavailable</span>
  return (
    <div className="task-progress">
      <progress aria-label="Completion" max={100} value={value} />
      <span>{value}%</span>
    </div>
  )
}
