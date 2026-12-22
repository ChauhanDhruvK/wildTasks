import LoginPage from '../pages/LoginPage'
import ProfilePage from '../pages/ProfilePage'
import { useAuth } from '../context/AuthContext'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import DashboardPage from '../pages/DashboardPage'
import ProjectsPage from '../pages/ProjectsPage'
import UsersPage from '../pages/UsersPage'
import TasksPage from '../pages/TasksPage'
import FieldLogsPage from '../pages/FieldLogsPage'
import SettingsPage from '../pages/SettingsPage'
import NotFoundPage from '../pages/NotFoundPage'

export default function AppRoutes() {
  const { user } = useAuth()
  const admin = user?.type === 'admin'
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate replace to="/dashboard" /> : <LoginPage />} />
      <Route element={user ? <AppLayout /> : <Navigate replace to="/login" />}>
        <Route path="profile" element={<ProfilePage />} />
        <Route path="access-denied" element={<section><h1 className="mb-4 text-2xl font-bold">Access denied</h1>
          <p>This page requires an administrator account.</p>
          <Link className="mt-5 inline-block text-primary underline" to="/dashboard">Return to dashboard</Link></section>} />
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="projects" element={<ProjectsPage />} />
        <Route path="users" element={admin ? <UsersPage /> : <Navigate to="/access-denied" replace />} />
        <Route path="tasks" element={<TasksPage />} />
        <Route path="logs" element={<FieldLogsPage />} />
        <Route path="settings" element={admin ? <SettingsPage /> : <Navigate to="/access-denied" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
