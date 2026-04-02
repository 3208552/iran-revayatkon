import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PERMISSION_KEYS, type SessionUser } from '../types';

type AuthState = {
  token: string | null;
  user: SessionUser | null;
  setSession: (token: string, user: SessionUser) => void;
  logout: () => void;
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setSession: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null }),
    }),
    {
      name: 'revayatbot-dashboard-auth',
    },
  ),
);

export function hasPermission(user: SessionUser, permission: string) {
  return (
    user.role === 'SUPER_ADMIN' ||
    user.permissions.includes('*') ||
    user.permissions.includes(permission)
  );
}

export function getDefaultAdminRoute(user: SessionUser | null) {
  if (!user) {
    return '/admin/login';
  }

  if (hasPermission(user, PERMISSION_KEYS.ANALYTICS_READ)) {
    return '/admin';
  }

  if (hasPermission(user, PERMISSION_KEYS.SUBMISSIONS_READ)) {
    return '/admin/submissions';
  }

  if (hasPermission(user, PERMISSION_KEYS.USERS_READ)) {
    return '/admin/users';
  }

  if (hasPermission(user, PERMISSION_KEYS.CONFIGS_READ)) {
    return '/admin/tutorials';
  }

  if (hasPermission(user, PERMISSION_KEYS.CATEGORIES_READ)) {
    return '/admin/categories';
  }

  return '/';
}
