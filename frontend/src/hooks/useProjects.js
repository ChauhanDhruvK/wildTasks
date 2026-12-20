import { getAllProjects } from '../services/projectService'
import usePagedList from './usePagedList'

export default function useProjects() {
  return usePagedList(getAllProjects, { filterKey: 'status', sortBy: 'projectName' })
}
