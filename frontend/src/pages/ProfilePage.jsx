import { useAuth } from '../context/AuthContext'
import Card from '../components/ui/Card'
import PageHeader from '../components/common/PageHeader'
import StatusBadge from '../components/ui/StatusBadge'

export default function ProfilePage() {
  const { user } = useAuth()
  return <>
    <PageHeader title="My Profile" description="Your registered account information" />
    <Card className="mt-6 max-w-xl p-6"><dl className="divide-y divide-line text-sm">
      {Object.entries({ Email: user.email, Mobile: user.mobile, 'User type': <StatusBadge value={user.type} />, 'User ID': user.userId })
        .map(([name, value]) => <div key={name} className="grid gap-2 py-4"><dt className="text-muted">{name}</dt>
          <dd className="wrap-anywhere font-medium">{value}</dd></div>)}
    </dl></Card>
  </>
}
