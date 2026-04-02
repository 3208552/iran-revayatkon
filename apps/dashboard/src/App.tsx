import type { ReactElement } from 'react';
import { Navigate, Route, BrowserRouter as Router, Routes } from 'react-router-dom';
import { DashboardShell } from './layout/dashboard-shell';
import { PublicShell } from './layout/public-shell';
import { CategoriesPage } from './pages/categories-page';
import { ConfigsPage } from './pages/configs-page';
import { DashboardHome } from './pages/dashboard-home';
import { ArchiveDetailPage } from './pages/archive-detail-page';
import { ArchivePage } from './pages/archive-page';
import { LoginPage } from './pages/login-page';
import { ReportsPage } from './pages/reports-page';
import { SubmissionsPage } from './pages/submissions-page';
import { SubmitStoryPage } from './pages/submit-story-page';
import { TutorialsPage } from './pages/tutorials-page';
import { UsersPage } from './pages/users-page';
import {
  getDefaultAdminRoute,
  hasPermission,
  useAuthStore,
} from './store/auth';
import { PERMISSION_KEYS } from './types';

function RequireAuth({ children }: { children: ReactElement }) {
  const token = useAuthStore((state) => state.token);
  return token ? children : <Navigate to="/admin/login" replace />;
}

function RequirePermission({
  permission,
  children,
}: {
  permission: string;
  children: ReactElement;
}) {
  const user = useAuthStore((state) => state.user);
  if (user && hasPermission(user, permission)) {
    return children;
  }
  return <Navigate to="/" replace />;
}

function AdminIndexRoute() {
  const user = useAuthStore((state) => state.user);

  if (!user) {
    return <Navigate to="/admin/login" replace />;
  }

  if (hasPermission(user, PERMISSION_KEYS.ANALYTICS_READ)) {
    return <DashboardHome />;
  }

  return <Navigate to={getDefaultAdminRoute(user)} replace />;
}

export default function App() {
  const token = useAuthStore((state) => state.token);

  return (
    <Router>
      <Routes>
        <Route
          path="/login"
          element={<Navigate to="/admin/login" replace />}
        />
        <Route
          path="/admin/login"
          element={token ? <Navigate to="/admin" replace /> : <LoginPage />}
        />
        <Route path="/" element={<PublicShell />}>
          <Route index element={<SubmitStoryPage />} />
          <Route path="archive" element={<ArchivePage />} />
          <Route path="archive/:id" element={<ArchiveDetailPage />} />
          <Route path="stories" element={<ArchivePage />} />
          <Route path="stories/:id" element={<ArchiveDetailPage />} />
          <Route path="submit" element={<SubmitStoryPage />} />
        </Route>
        <Route
          path="/admin"
          element={
            <RequireAuth>
              <DashboardShell />
            </RequireAuth>
          }
        >
          <Route index element={<AdminIndexRoute />} />
          <Route
            path="submissions"
            element={
              <RequirePermission permission={PERMISSION_KEYS.SUBMISSIONS_READ}>
                <SubmissionsPage />
              </RequirePermission>
            }
          />
          <Route
            path="categories"
            element={
              <RequirePermission permission={PERMISSION_KEYS.CATEGORIES_READ}>
                <CategoriesPage />
              </RequirePermission>
            }
          />
          <Route
            path="configs"
            element={
              <RequirePermission permission={PERMISSION_KEYS.CONFIGS_READ}>
                <ConfigsPage />
              </RequirePermission>
            }
          />
          <Route
            path="tutorials"
            element={
              <RequirePermission permission={PERMISSION_KEYS.CONFIGS_READ}>
                <TutorialsPage />
              </RequirePermission>
            }
          />
          <Route
            path="users"
            element={
              <RequirePermission permission={PERMISSION_KEYS.USERS_READ}>
                <UsersPage />
              </RequirePermission>
            }
          />
          <Route
            path="reports"
            element={
              <RequirePermission permission={PERMISSION_KEYS.ANALYTICS_READ}>
                <ReportsPage />
              </RequirePermission>
            }
          />
        </Route>
      </Routes>
    </Router>
  );
}
