import { getAllUsers } from '../services/userService'
import usePagedList from './usePagedList'

export default function useUsers() {
  return usePagedList(getAllUsers, { filterKey: 'type', sortBy: 'email' })
}
