import { userTypes } from '../../config/statusConfig'
import Badge from '../ui/Badge'

export default function UserTypeBadge({ type }) {
  const option = userTypes.find(item => item.value === type)
  return <Badge tone={option?.tone}>{option?.label ?? 'Unknown'}</Badge>
}
