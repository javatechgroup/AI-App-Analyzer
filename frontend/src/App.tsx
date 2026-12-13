import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { NewRunPage } from './pages/NewRunPage';
import { RunsHistoryPage } from './pages/RunsHistoryPage';
import { RunDetailPage } from './pages/RunDetailPage';
import { AdminManagersPage } from './pages/AdminManagersPage';
import { ManagerTeamPage } from './pages/ManagerTeamPage';
import type { Role } from './types/api';

function RequireAuth({ children, allowedRoles }: { children: ReactNode; allowedRoles?: Role[] }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="projects" element={<ProjectsPage />} />
            <Route path="runs" element={<RunsHistoryPage />} />
            <Route path="runs/new" element={<NewRunPage />} />
            <Route path="runs/:runId" element={<RunDetailPage />} />
            <Route
              path="admin/managers"
              element={
                <RequireAuth allowedRoles={['ADMIN']}>
                  <AdminManagersPage />
                </RequireAuth>
              }
            />
            <Route
              path="manager/team"
              element={
                <RequireAuth allowedRoles={['MANAGER']}>
                  <ManagerTeamPage />
                </RequireAuth>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
