import { LayoutDashboard, FolderOpen, UsersRound, ListChecks, NotebookPen, Settings } from 'lucide-react'

export const modules = [
  { path: '/projects', label: 'Projects', icon: FolderOpen, tone: 'green',
    summary: 'Project plans and timelines' },
  { path: '/users', label: 'Users', icon: UsersRound, tone: 'blue',
    summary: 'Team members and roles' },
  { path: '/tasks', label: 'Tasks', icon: ListChecks, tone: 'amber',
    summary: 'Assignments and progress' },
  { path: '/logs', label: 'Field Logs', icon: NotebookPen, tone: 'teal',
    summary: 'Field observations and notes' },
]

export const navigation = [
  { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  ...modules,
  { path: '/settings', label: 'Settings', icon: Settings },
]
