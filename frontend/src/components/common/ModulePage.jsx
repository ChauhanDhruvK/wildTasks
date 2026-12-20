import { useOutletContext } from 'react-router-dom'
import PageHeader from './PageHeader'
import Card from '../ui/Card'
import Badge from '../ui/Badge'

export default function ModulePage({ title, description, phase }) {
  const { page } = useOutletContext()
  const Icon = page.icon
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card className="mt-7 flex flex-col items-center gap-4 px-6 py-16 text-center">
        <span className="module-icon" data-tone={page.tone}><Icon size={26} aria-hidden="true" /></span>
        <h2 className="text-xl font-bold">{page.label} will be available in Phase {phase}</h2>
        <Badge>Planned</Badge>
      </Card>
    </>
  )
}
