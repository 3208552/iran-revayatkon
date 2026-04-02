import {
  BarChart3,
  BookOpen,
  FileText,
  FolderTree,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { hasPermission, useAuthStore } from '../store/auth';
import { PERMISSION_KEYS, ROLE_LABELS } from '../types';

const navigationItems = [
  {
    to: '/admin',
    icon: LayoutDashboard,
    label: 'داشبورد',
    permission: PERMISSION_KEYS.ANALYTICS_READ,
  },
  {
    to: '/admin/submissions',
    icon: FileText,
    label: 'روایت‌ها',
    permission: PERMISSION_KEYS.SUBMISSIONS_READ,
  },
  {
    to: '/admin/users',
    icon: Users,
    label: 'کاربران و مدیران',
    permission: PERMISSION_KEYS.USERS_READ,
  },
  {
    to: '/admin/tutorials',
    icon: BookOpen,
    label: 'آموزش‌ها',
    permission: PERMISSION_KEYS.CONFIGS_READ,
  },
  {
    to: '/admin/categories',
    icon: FolderTree,
    label: 'دسته‌بندی‌ها',
    permission: PERMISSION_KEYS.CATEGORIES_READ,
  },
  {
    to: '/admin/configs',
    icon: MessageSquareText,
    label: 'متن‌ها و تنظیمات',
    permission: PERMISSION_KEYS.CONFIGS_READ,
  },
  {
    to: '/admin/reports',
    icon: BarChart3,
    label: 'گزارش‌ها',
    permission: PERMISSION_KEYS.ANALYTICS_READ,
  },
] as const;

export function DashboardShell() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const displayName =
    user?.role === 'SUPER_ADMIN'
      ? 'مدیر کل روایت‌ کن'
      : user?.displayName || 'مدیر سامانه';

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <button
        aria-hidden={!sidebarOpen}
        className={`sidebar-backdrop${sidebarOpen ? ' visible' : ''}`}
        onClick={() => setSidebarOpen(false)}
        tabIndex={sidebarOpen ? 0 : -1}
        type="button"
      />

      <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="sidebar-mobile-head">
          <strong>منوی مدیریت</strong>
          <button
            aria-label="بستن منو"
            className="ghost-button sidebar-close-button"
            onClick={() => setSidebarOpen(false)}
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <div className="brand-block">
          <div className="brand-mark">
            <Shield size={22} />
          </div>
          <div>
            <strong>پنل مدیریت روایت‌کن</strong>
            <span>مدیریت روایت‌های مردمی جنگ، آموزش‌ها و گزارش‌های سامانه</span>
          </div>
        </div>

        <nav className="side-nav">
          {navigationItems
            .filter((item) => (user ? hasPermission(user, item.permission) : false))
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/admin'}
                className={({ isActive }) =>
                  `nav-item${isActive ? ' nav-item-active' : ''}`
                }
              >
                <item.icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            ))}
        </nav>
      </aside>

      <div className="main-panel">
        <header className="topbar">
          <div className="topbar-hero-wrap">
            <button
              aria-label="باز کردن منوی مدیریت"
              className="ghost-button admin-mobile-menu"
              onClick={() => setSidebarOpen(true)}
              type="button"
            >
              <Menu size={18} />
            </button>

            <div className="hero-strip">
              <div className="hero-icon iran-flag-mark" aria-hidden="true">
                <span className="flag-wave flag-green" />
                <span className="flag-wave flag-white" />
                <span className="flag-wave flag-red" />
              </div>
              <div>
                <strong>داشبورد مدیریتی روایت‌های مردمی جنگ</strong>
                <p>
                  مدیریت بازوی بله، بررسی روایت‌ها، تنظیم متن‌ها و آرشیو دیجیتال
                  در یک پنل واحد
                </p>
              </div>
            </div>
          </div>

          <div className="topbar-user">
            <div>
              <strong>{displayName}</strong>
              <span>{ROLE_LABELS[user?.role ?? 'ADMIN']}</span>
            </div>
            <button className="ghost-button" onClick={logout} type="button">
              خروج
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
