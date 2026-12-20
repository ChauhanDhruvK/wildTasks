import { environment } from '../config/env'
import Card from '../components/ui/Card'
import PageHeader from '../components/common/PageHeader'

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Application settings are read-only for now." />
      <Card className="mt-7 max-w-2xl p-6">
        <h2 className="text-lg font-bold">Application information</h2>
        <dl className="mt-3 divide-y divide-line">
          {Object.entries({ Application: 'wildTasks', Environment: environment, 'Connection checks': 'On startup and manual refresh' })
            .map(([key, value]) => (
              <div key={key} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <dt className="text-muted">{key}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
        </dl>
      </Card>
    </>
  )
}
