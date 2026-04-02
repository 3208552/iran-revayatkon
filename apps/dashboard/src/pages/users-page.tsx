import { useEffect, useMemo, useState } from 'react';
import { Crown, Save, ShieldPlus, UserRound } from 'lucide-react';
import { api } from '../lib/api';
import { hasPermission, useAuthStore } from '../store/auth';
import {
  CONTENT_TYPE_LABELS,
  PERMISSION_KEYS,
  ROLE_LABELS,
  STATUS_LABELS,
  type PermissionCatalogEntry,
  type SessionUser,
  type Submission,
} from '../types';

type ManagedUser = SessionUser;

type CreateAdminForm = {
  login: string;
  password: string;
  displayName: string;
  role: 'ADMIN' | 'SUPER_ADMIN';
  permissions: string[];
};

type UserSubmissionsResponse = {
  user: ManagedUser;
  submissions: Submission[];
};

const initialCreateForm: CreateAdminForm = {
  login: '',
  password: '',
  displayName: '',
  role: 'ADMIN',
  permissions: [],
};

const CONTENT_MANAGER_PERMISSIONS = [
  PERMISSION_KEYS.SUBMISSIONS_READ,
  PERMISSION_KEYS.SUBMISSIONS_REVIEW,
  PERMISSION_KEYS.SUBMISSIONS_PUBLISH,
  PERMISSION_KEYS.SUBMISSIONS_REQUEST_INFO,
  PERMISSION_KEYS.CATEGORIES_READ,
  PERMISSION_KEYS.CONFIGS_READ,
  PERMISSION_KEYS.CONFIGS_WRITE,
];

const REVIEW_EXPERT_PERMISSIONS = [
  PERMISSION_KEYS.SUBMISSIONS_READ,
  PERMISSION_KEYS.SUBMISSIONS_EXPERT_COMMENT,
];

function uniquePermissions(permissions: string[]) {
  return Array.from(new Set(permissions));
}

export function UsersPage() {
  const currentUser = useAuthStore((state) => state.user);
  const canWrite = useMemo(
    () => (currentUser ? hasPermission(currentUser, PERMISSION_KEYS.USERS_WRITE) : false),
    [currentUser],
  );

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<PermissionCatalogEntry[]>([]);
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
  const [selectedUserSubmissions, setSelectedUserSubmissions] = useState<Submission[]>([]);
  const [createForm, setCreateForm] = useState<CreateAdminForm>(initialCreateForm);
  const [editPermissions, setEditPermissions] = useState<string[]>([]);
  const [editRole, setEditRole] = useState<'USER' | 'ADMIN' | 'SUPER_ADMIN'>('USER');
  const [editActive, setEditActive] = useState(true);

  const loadData = async () => {
    const [usersResponse, permissionsResponse] = await Promise.all([
      api.get<ManagedUser[]>('/admin/users'),
      api.get<PermissionCatalogEntry[]>('/admin/users/permissions/catalog'),
    ]);
    setUsers(usersResponse.data);
    setPermissionCatalog(permissionsResponse.data);
  };

  const loadUserSubmissions = async (userId: string) => {
    const response = await api.get<UserSubmissionsResponse>(`/admin/users/${userId}/submissions`);
    setSelectedUserSubmissions(response.data.submissions);
  };

  useEffect(() => {
    let isMounted = true;

    void Promise.all([
      api.get<ManagedUser[]>('/admin/users'),
      api.get<PermissionCatalogEntry[]>('/admin/users/permissions/catalog'),
    ]).then(([usersResponse, permissionsResponse]) => {
      if (isMounted) {
        setUsers(usersResponse.data);
        setPermissionCatalog(permissionsResponse.data);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const applyCreatePreset = (
    preset: 'CONTENT_MANAGER' | 'REVIEW_EXPERT' | 'SUPER_ADMIN',
  ) => {
    if (preset === 'SUPER_ADMIN') {
      setCreateForm((current) => ({
        ...current,
        role: 'SUPER_ADMIN',
        permissions: ['*'],
      }));
      return;
    }

    setCreateForm((current) => ({
      ...current,
      role: 'ADMIN',
      permissions:
        preset === 'CONTENT_MANAGER'
          ? CONTENT_MANAGER_PERMISSIONS
          : REVIEW_EXPERT_PERMISSIONS,
    }));
  };

  const applyEditPreset = (
    preset: 'CONTENT_MANAGER' | 'REVIEW_EXPERT' | 'SUPER_ADMIN' | 'USER',
  ) => {
    if (preset === 'SUPER_ADMIN') {
      setEditRole('SUPER_ADMIN');
      setEditPermissions(['*']);
      return;
    }

    if (preset === 'USER') {
      setEditRole('USER');
      setEditPermissions([]);
      return;
    }

    setEditRole('ADMIN');
    setEditPermissions(
      preset === 'CONTENT_MANAGER'
        ? CONTENT_MANAGER_PERMISSIONS
        : REVIEW_EXPERT_PERMISSIONS,
    );
  };

  const createAdmin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await api.post('/admin/users', {
      ...createForm,
      permissions:
        createForm.role === 'SUPER_ADMIN'
          ? ['*']
          : uniquePermissions(createForm.permissions),
    });
    setCreateForm(initialCreateForm);
    await loadData();
  };

  const saveUser = async () => {
    if (!selectedUser) {
      return;
    }

    await api.patch(`/admin/users/${selectedUser.id}`, {
      role: editRole,
      permissions:
        editRole === 'SUPER_ADMIN'
          ? ['*']
          : editRole === 'USER'
            ? []
            : uniquePermissions(editPermissions),
      isActive: editActive,
    });
    await loadData();
    await loadUserSubmissions(selectedUser.id);
  };

  return (
    <div className="page-stack">
      <section className="page-head">
        <div>
          <div className="section-kicker">کاربران و مدیران</div>
          <h1>مدیریت دسترسی، مشارکت و وضعیت کاربران</h1>
          <p>
            در این بخش می‌توانید کاربران سامانه را ببینید، میزان مشارکت‌شان را
            بسنجید و حساب‌ها را مدیریت کنید.
          </p>
        </div>
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">ایجاد مدیر</div>
              <h2>افزودن سوپر ادمین یا ادمین محتوا</h2>
            </div>
          </div>

          <form className="stack-form" onSubmit={createAdmin}>
            <div className="two-column-form">
              <label className="field">
                <span>نام کاربری</span>
                <input
                  value={createForm.login}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      login: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>رمز عبور</span>
                <input
                  type="password"
                  value={createForm.password}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      password: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div className="two-column-form">
              <label className="field">
                <span>نام نمایشی</span>
                <input
                  value={createForm.displayName}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      displayName: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="field">
                <span>نقش</span>
                <select
                  value={createForm.role}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      role: event.target.value as 'ADMIN' | 'SUPER_ADMIN',
                      permissions:
                        event.target.value === 'SUPER_ADMIN'
                          ? ['*']
                          : current.permissions.filter((item) => item !== '*'),
                    }))
                  }
                >
                  <option value="ADMIN">ادمین محتوا</option>
                  <option value="SUPER_ADMIN">سوپر ادمین</option>
                </select>
              </label>
            </div>

            <div className="request-box">
              <strong>قالب‌های دسترسی آماده</strong>
              <div className="button-row wrap">
                <button className="ghost-button" onClick={() => applyCreatePreset('CONTENT_MANAGER')} type="button">
                  ادمین محتوا
                </button>
                <button className="ghost-button" onClick={() => applyCreatePreset('REVIEW_EXPERT')} type="button">
                  کارشناس بررسی
                </button>
                <button className="ghost-button" onClick={() => applyCreatePreset('SUPER_ADMIN')} type="button">
                  مدیر کل
                </button>
              </div>
            </div>

            {createForm.role === 'SUPER_ADMIN' ? (
              <div className="request-box">
                <strong>مدیر کل</strong>
                <p>برای مدیر کل، دسترسی کامل به‌صورت خودکار با کلید `*` ثبت می‌شود.</p>
              </div>
            ) : (
              <div className="permission-grid">
                {permissionCatalog.map((permission) => (
                  <label key={permission.key} className="permission-card">
                    <input
                      type="checkbox"
                      checked={createForm.permissions.includes(permission.key)}
                      onChange={(event) =>
                        setCreateForm((current) => ({
                          ...current,
                          permissions: event.target.checked
                            ? uniquePermissions([...current.permissions, permission.key])
                            : current.permissions.filter((item) => item !== permission.key),
                        }))
                      }
                    />
                    <div>
                      <strong>{permission.title}</strong>
                      <p>{permission.description}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            <button className="primary-button" type="submit" disabled={!canWrite}>
              <ShieldPlus size={16} />
              ایجاد مدیر
            </button>
          </form>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">فهرست کاربران</div>
              <h2>همه کاربران و مدیران</h2>
            </div>
          </div>

          <div className="list-stack">
            {users.map((user) => (
              <button
                key={user.id}
                className={`list-card${selectedUser?.id === user.id ? ' active' : ''}`}
                onClick={() => {
                  setSelectedUser(user);
                  setEditPermissions(user.permissions ?? []);
                  setEditRole(user.role);
                  setEditActive(user.isActive ?? true);
                  void loadUserSubmissions(user.id);
                }}
                type="button"
              >
                <div className="list-card-top">
                  <strong>{user.displayName}</strong>
                  <span className="pill muted">{ROLE_LABELS[user.role]}</span>
                </div>
                <p>{user.login ?? user.username ?? user.baleUserId ?? 'بدون شناسه'}</p>
                <div className="meta-row">
                  <span>مشارکت: {user.submissionsCount ?? 0}</span>
                  <span>{user.isActive === false ? 'غیرفعال' : 'فعال'}</span>
                </div>
              </button>
            ))}
          </div>
        </article>
      </section>

      {selectedUser ? (
        <section className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">جزئیات کاربر</div>
              <h2>{selectedUser.displayName}</h2>
            </div>
            <div className="mini-badge">
              {selectedUser.role === 'SUPER_ADMIN' ? <Crown size={14} /> : <UserRound size={14} />}
              {ROLE_LABELS[selectedUser.role]}
            </div>
          </div>

          <div className="two-column-form">
            <label className="field">
              <span>نقش</span>
              <select
                value={editRole}
                onChange={(event) => {
                  const nextRole = event.target.value as 'USER' | 'ADMIN' | 'SUPER_ADMIN';
                  setEditRole(nextRole);
                  if (nextRole === 'SUPER_ADMIN') {
                    setEditPermissions(['*']);
                    return;
                  }
                  if (nextRole === 'USER') {
                    setEditPermissions([]);
                    return;
                  }
                  setEditPermissions((current) => current.filter((item) => item !== '*'));
                }}
              >
                <option value="USER">کاربر</option>
                <option value="ADMIN">ادمین محتوا</option>
                <option value="SUPER_ADMIN">سوپر ادمین</option>
              </select>
            </label>

            <label className="toggle-field">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(event) => setEditActive(event.target.checked)}
              />
              <span>حساب فعال باشد</span>
            </label>
          </div>

          <div className="request-box">
            <strong>تغییر سریع نقش</strong>
            <div className="button-row wrap">
              <button className="ghost-button" onClick={() => applyEditPreset('CONTENT_MANAGER')} type="button">
                ادمین محتوا
              </button>
              <button className="ghost-button" onClick={() => applyEditPreset('REVIEW_EXPERT')} type="button">
                کارشناس بررسی
              </button>
              <button className="ghost-button" onClick={() => applyEditPreset('SUPER_ADMIN')} type="button">
                مدیر کل
              </button>
              <button className="ghost-button" onClick={() => applyEditPreset('USER')} type="button">
                کاربر عادی
              </button>
            </div>
          </div>

          {editRole === 'SUPER_ADMIN' ? (
            <div className="request-box">
              <strong>مدیر کل</strong>
              <p>دسترسی کامل این کاربر با کلید `*` نگه داشته می‌شود.</p>
            </div>
          ) : editRole !== 'USER' ? (
            <div className="permission-grid">
              {permissionCatalog.map((permission) => (
                <label key={permission.key} className="permission-card">
                  <input
                    type="checkbox"
                    checked={editPermissions.includes(permission.key)}
                    onChange={(event) =>
                      setEditPermissions((current) =>
                        event.target.checked
                          ? uniquePermissions([...current, permission.key])
                          : current.filter((item) => item !== permission.key),
                      )
                    }
                  />
                  <div>
                    <strong>{permission.title}</strong>
                    <p>{permission.description}</p>
                  </div>
                </label>
              ))}
            </div>
          ) : null}

          <button className="primary-button" onClick={saveUser} disabled={!canWrite} type="button">
            <Save size={16} />
            ذخیره تغییرات
          </button>

          <div className="panel-head">
            <div>
              <div className="section-kicker">روایت‌های کاربر</div>
              <h2>{selectedUserSubmissions.length} مورد</h2>
            </div>
          </div>

          <div className="list-stack">
            {selectedUserSubmissions.map((submission) => (
              <div key={submission.id} className="list-card">
                <div className="list-card-top">
                  <strong>{submission.title ?? 'روایت بدون عنوان'}</strong>
                  <span className="pill muted">
                    {STATUS_LABELS[submission.status] ?? submission.status}
                  </span>
                </div>
                <p>
                  {CONTENT_TYPE_LABELS[submission.contentType]} •{' '}
                  {submission.city ?? 'مکان نامشخص'}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
