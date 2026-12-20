import { getAllTasks } from '../services/taskService'
import usePagedList from './usePagedList'

const filterKeys = ['projectId', 'userId', 'taskStatus', 'taskFreq', 'taskType', 'minPercentage', 'maxPercentage']

export default function useTasks() {
  const list = usePagedList(getAllTasks, { filterKeys, sortBy: 'taskName' })
  const filtered = Boolean(list.query.search) || filterKeys.some(key => list.query[key] !== '')
  return { ...list, filtered }
}
