import { statusConfig } from '../../config/statusConfig'
import Badge from './Badge'

export default function StatusBadge({ value }) {
  return <Badge tone={statusConfig.get(value)}>
    {typeof value === 'string' && value.trim() ? value : 'Unknown'}
  </Badge>
}
