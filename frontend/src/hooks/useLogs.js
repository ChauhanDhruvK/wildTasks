import { getAllLogs } from '../services/logService'
import { textFilters } from '../components/logs/logFields'
import usePagedList from './usePagedList'

const filterKeys = [...textFilters, 'hasLocation', 'hasPhoto']

export default function useLogs() {
  const list = usePagedList(getAllLogs, { filterKeys, sortBy: 'logType' })
  return { ...list, filtered: Boolean(list.query.search) || filterKeys.some(key => list.query[key] !== '') }
}
