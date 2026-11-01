// Màn hình "Tài khoản" (F01b, plan TASK-B02): danh sách có phân trang, sắp xếp, lọc vai trò / trạng thái / nhà máy, tìm;
// tạo, sửa, khóa, gán nhà máy, đặt lại mật khẩu, xóa. Nút ẩn theo quyền chỉ để gọn giao diện; server kiểm lại mọi thao tác
// (quyền, A7, không tự thao tác trên tài khoản mình).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { DeleteUserDialog, FactoriesDialog, ResetPasswordDialog, UserFormDialog } from './UserDialogs';
import * as api from './usersApi';
import type { FactoryOption, RoleOption, UserAccount } from './usersApi';

type DialogState =
  | { kind: 'create' }
  | { kind: 'edit'; user: UserAccount }
  | { kind: 'factories'; user: UserAccount }
  | { kind: 'password'; user: UserAccount }
  | { kind: 'delete'; user: UserAccount };

type Message = { kind: 'ok' | 'error'; text: string };

export function UsersPage() {
  const { user: me } = useAuth();
  const { t } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm các effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'username' });
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [factoryFilter, setFactoryFilter] = useState('');
  const [rows, setRows] = useState<UserAccount[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [factories, setFactories] = useState<FactoryOption[]>([]);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const showError = useCallback((err: unknown, fallback: (m: typeof t.users.error) => string) => {
    if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
    setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : fallback(tRef.current.users.error) });
  }, []);

  // Ô chọn vai trò, nhà máy: tải một lần khi mở màn hình.
  useEffect(() => {
    api.listRoles().then(setRoles, (err: unknown) => showError(err, (m) => m.roles));
    api.listFactories().then(setFactories, (err: unknown) => showError(err, (m) => m.factories));
  }, [showError]);

  const queryString = useMemo(
    () =>
      toQueryString(query, {
        role: roleFilter || undefined,
        isActive: statusFilter || undefined,
        factoryId: factoryFilter || undefined,
      }),
    [query, roleFilter, statusFilter, factoryFilter],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .listUsers(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) showError(err, (m) => m.list);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey, showError]);

  const factoryLabel = useMemo(() => new Map(factories.map((f) => [f.factoryId, f.factoryCode])), [factories]);
  const actorIsAdmin = me?.role === 'ADMIN';

  function done(text: string) {
    setDialog(null);
    setMessage({ kind: 'ok', text });
    setReloadKey((k) => k + 1);
  }

  async function lockFromDelete(user: UserAccount) {
    try {
      await api.updateUser(user.userId, { fullName: user.fullName, email: user.email, role: user.role, isActive: false });
      done(t.users.lockedNotice(user.username));
    } catch (err) {
      setDialog(null);
      showError(err, (m) => m.lock);
    }
  }

  /** A7 chỉ để ẩn nút: người không phải ADMIN không thao tác trên tài khoản ADMIN (server vẫn chặn). */
  const canTouch = (u: UserAccount) => actorIsAdmin || u.role !== 'ADMIN';
  const isSelf = (u: UserAccount) => u.userId === me?.userId;

  const columns: Column<UserAccount>[] = [
    { key: 'username', label: t.users.col.username, sortKey: 'username', render: (u) => <span className="font-medium">{u.username}</span> },
    {
      key: 'fullName',
      label: t.users.col.fullName,
      sortKey: 'fullName',
      render: (u) => (
        <div>
          {u.fullName}
          {u.email && <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>}
        </div>
      ),
    },
    { key: 'role', label: t.users.col.role, sortKey: 'role', render: (u) => `${u.roleName} (${u.role})` },
    {
      key: 'factories',
      label: t.users.col.factories,
      render: (u) =>
        u.factoryScope === 'ALL' ? (
          <span className="text-slate-500 dark:text-slate-400">{t.users.allFactories}</span>
        ) : u.factoryIds.length === 0 ? (
          <span className="text-amber-700 dark:text-amber-400">{t.users.unassigned}</span>
        ) : (
          u.factoryIds.map((id) => factoryLabel.get(id) ?? `#${id}`).join(', ')
        ),
    },
    {
      key: 'isActive',
      label: t.users.col.status,
      sortKey: 'isActive',
      render: (u) => (
        <span
          className={`rounded px-2 py-0.5 text-xs ${
            u.isActive ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
          }`}
        >
          {u.isActive ? t.users.active : t.users.locked}
        </span>
      ),
    },
    {
      key: 'actions',
      label: t.users.col.actions,
      render: (u) => (
        <div className="flex flex-wrap gap-1">
          {can(me, 'user.update') && canTouch(u) && (
            <>
              <button type="button" className={BUTTON} onClick={() => setDialog({ kind: 'edit', user: u })}>
                {t.users.action.edit}
              </button>
              <button type="button" className={BUTTON} onClick={() => setDialog({ kind: 'factories', user: u })}>
                {t.users.action.assignFactories}
              </button>
              {!isSelf(u) && (
                <button type="button" className={BUTTON} onClick={() => setDialog({ kind: 'password', user: u })}>
                  {t.users.action.resetPassword}
                </button>
              )}
            </>
          )}
          {can(me, 'user.delete') && canTouch(u) && !isSelf(u) && (
            <button type="button" className={`${BUTTON} text-red-700 dark:text-red-400`} onClick={() => setDialog({ kind: 'delete', user: u })}>
              {t.users.action.delete}
            </button>
          )}
        </div>
      ),
    },
  ];

  const filterSelect = (label: string, value: string, onChange: (v: string) => void, options: [string, string][]) => (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <select
        className={`${INPUT} w-auto`}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setQuery((q) => ({ ...q, page: 1 }));
        }}
      >
        <option value="">{t.users.all}</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t.users.title}</h1>
        {can(me, 'user.create') && (
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setDialog({ kind: 'create' })}>
            {t.users.createAction}
          </button>
        )}
      </div>

      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'ok' ? ALERT_OK : ALERT_ERROR}>
          {localizeApiMessage(message.text)}
        </p>
      )}

      <div className={`${CARD} p-4`}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(u) => u.userId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={t.users.searchPlaceholder}
          emptyText={message?.kind === 'error' ? t.users.error.list : t.users.empty}
          filters={
            <>
              {filterSelect(t.users.filter.role, roleFilter, setRoleFilter, roles.map((r) => [r.roleCode, r.roleName]))}
              {filterSelect(t.users.filter.status, statusFilter, setStatusFilter, [
                ['true', t.users.active],
                ['false', t.users.locked],
              ])}
              {filterSelect(t.users.filter.factory, factoryFilter, setFactoryFilter, factories.map((f) => [String(f.factoryId), f.factoryCode]))}
            </>
          }
        />
      </div>

      {dialog?.kind === 'create' && (
        <UserFormDialog user={null} roles={roles} factories={factories} actorIsAdmin={actorIsAdmin} onClose={() => setDialog(null)} onSaved={(_u, text) => done(text)} />
      )}
      {dialog?.kind === 'edit' && (
        <UserFormDialog user={dialog.user} roles={roles} factories={factories} actorIsAdmin={actorIsAdmin} onClose={() => setDialog(null)} onSaved={(_u, text) => done(text)} />
      )}
      {dialog?.kind === 'factories' && <FactoriesDialog user={dialog.user} factories={factories} onClose={() => setDialog(null)} onSaved={(_u, text) => done(text)} />}
      {dialog?.kind === 'password' && <ResetPasswordDialog user={dialog.user} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'delete' && (
        <DeleteUserDialog
          user={dialog.user}
          canLock={can(me, 'user.update')}
          onClose={() => setDialog(null)}
          onDeleted={done}
          onLock={() => void lockFromDelete(dialog.user)}
        />
      )}
    </section>
  );
}
