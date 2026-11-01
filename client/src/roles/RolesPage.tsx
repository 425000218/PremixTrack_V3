// Màn hình "Phân quyền" (F01c, US-ADM-04, UF-12): danh sách vai trò (phân trang, sắp xếp, lọc phạm vi, tìm), ma trận quyền
// vai trò × quyền (chỉ xem), tạo / sửa / xóa vai trò. Nút ẩn theo quyền chỉ để gọn giao diện; server kiểm lại mọi thao tác
// (role.manage, ADMIN khóa A4, mã quyền A1). Đổi quyền có hiệu lực ở request kế tiếp của người dùng thuộc vai trò (A6).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { DeleteRoleDialog, RoleFormDialog } from './RoleDialogs';
import * as api from './rolesApi';
import type { PermissionCatalog, RoleView } from './rolesApi';

type DialogState = { kind: 'create' } | { kind: 'open'; role: RoleView } | { kind: 'delete'; role: RoleView };
type Message = { kind: 'ok' | 'error'; text: string };
type Tab = 'roles' | 'matrix';

function MatrixTab({ catalog, roles }: { catalog: PermissionCatalog; roles: RoleView[] }) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
      <table className="w-full min-w-max text-left text-sm">
        <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              {t.roles.matrix.permission}
            </th>
            {roles.map((r) => (
              <th key={r.roleCode} scope="col" className="px-3 py-2 text-center font-medium" title={r.roleName}>
                {r.roleCode}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {catalog.groups.map((g) => (
            <MatrixGroup key={g.group} label={g.label} permissions={catalog.permissions.filter((p) => p.group === g.group)} roles={roles} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MatrixGroup(props: { label: string; permissions: PermissionCatalog['permissions']; roles: RoleView[] }) {
  const { t } = useI18n();
  return (
    <>
      <tr className="bg-slate-50/70 dark:bg-slate-800/30">
        <th scope="rowgroup" colSpan={props.roles.length + 1} className="px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {props.label}
        </th>
      </tr>
      {props.permissions.map((p) => (
        <tr key={p.code} className="border-t border-slate-100 dark:border-slate-800">
          <th scope="row" className="px-3 py-1.5 text-left font-normal">
            {p.label} <code className="text-xs text-slate-500 dark:text-slate-400">{p.code}</code>
          </th>
          {props.roles.map((r) => {
            const on = r.permissions.includes(p.code);
            return (
              <td key={r.roleCode} className="px-3 py-1.5 text-center">
                <span className={on ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'} aria-label={on ? t.roles.matrix.granted : t.roles.matrix.notGranted}>
                  {on ? '✓' : '–'}
                </span>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

export function RolesPage() {
  const { user: me } = useAuth();
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm các effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const canManage = can(me, 'role.manage');
  const [tab, setTab] = useState<Tab>('roles');
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'roleCode' });
  const [scopeFilter, setScopeFilter] = useState('');
  const [rows, setRows] = useState<RoleView[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [allRoles, setAllRoles] = useState<RoleView[]>([]);
  const [catalog, setCatalog] = useState<PermissionCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const showError = useCallback((err: unknown, fallback: (m: typeof t.roles.error) => string) => {
    if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
    setLoadError(err instanceof ApiError ? err.message : fallback(tRef.current.roles.error));
  }, []);

  // Danh mục quyền (hằng số ở server, A1): tải một lần, tải lại khi bấm "Thử lại".
  useEffect(() => {
    const controller = new AbortController();
    api.getPermissionCatalog(controller.signal).then(setCatalog, (err: unknown) => {
      if (!controller.signal.aborted) showError(err, (m) => m.catalog);
    });
    return () => controller.abort();
  }, [reloadKey, showError]);

  const queryString = useMemo(() => toQueryString(query, { factoryScope: scopeFilter || undefined }), [query, scopeFilter]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    api
      .listRoles(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) showError(err, (m) => m.roles);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey, showError]);

  // Ma trận cần mọi vai trò (không phân trang): tải khi mở tab và sau mỗi thay đổi.
  useEffect(() => {
    if (tab !== 'matrix') return;
    const controller = new AbortController();
    api.listRoles(toQueryString({ ...DEFAULT_TABLE_QUERY, pageSize: 'all', sort: 'roleCode' }), controller.signal).then(
      (res) => setAllRoles(res.data),
      (err: unknown) => {
        if (!controller.signal.aborted) showError(err, (m) => m.matrix);
      },
    );
    return () => controller.abort();
  }, [tab, reloadKey, showError]);

  function done(text: string) {
    setDialog(null);
    setMessage({ kind: 'ok', text });
    setReloadKey((k) => k + 1);
  }

  const columns: Column<RoleView>[] = [
    { key: 'roleCode', label: t.roles.col.code, sortKey: 'roleCode', render: (r) => <span className="font-medium">{r.roleCode}</span> },
    {
      key: 'roleName',
      label: t.roles.col.name,
      sortKey: 'roleName',
      render: (r) => (
        <div>
          {r.roleName}
          {r.isSystem && <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-xs dark:bg-slate-700">{t.roles.system}</span>}
          {r.description && <div className="text-xs text-slate-500 dark:text-slate-400">{r.description}</div>}
        </div>
      ),
    },
    { key: 'factoryScope', label: t.roles.col.scope, sortKey: 'factoryScope', render: (r) => t.roles.scope[r.factoryScope] },
    { key: 'permissions', label: t.roles.col.permissionCount, render: (r) => fmt.int(r.permissions.length) },
    { key: 'userCount', label: t.roles.col.userCount, sortKey: 'userCount', render: (r) => fmt.int(r.userCount) },
    {
      key: 'actions',
      label: t.roles.col.actions,
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <button type="button" className={BUTTON} onClick={() => setDialog({ kind: 'open', role: r })}>
            {canManage && !r.isSystem ? t.roles.edit : t.roles.view}
          </button>
          {canManage && !r.isSystem && (
            <button type="button" className={`${BUTTON} text-red-700 dark:text-red-400`} onClick={() => setDialog({ kind: 'delete', role: r })}>
              {t.roles.delete}
            </button>
          )}
        </div>
      ),
    },
  ];

  const tabButton = (value: Tab, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === value}
      onClick={() => setTab(value)}
      className={`rounded px-3 py-1.5 text-sm ${tab === value ? 'bg-sky-100 font-semibold text-sky-900 dark:bg-sky-900/40 dark:text-sky-100' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
    >
      {label}
    </button>
  );

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">{t.roles.title}</h1>
        {canManage && catalog && (
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setDialog({ kind: 'create' })}>
            {t.roles.createAction}
          </button>
        )}
      </div>

      {message && (
        <p role="status" className={ALERT_OK}>
          {localizeApiMessage(message.text)}
        </p>
      )}
      {loadError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(loadError)}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.roles.retry}
          </button>
        </div>
      )}

      <div role="tablist" aria-label={t.roles.tab.group} className="flex gap-1">
        {tabButton('roles', t.roles.tab.roles)}
        {tabButton('matrix', t.roles.tab.matrix)}
      </div>

      <div className={`${CARD} p-4`}>
        {tab === 'roles' ? (
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(r) => r.roleCode}
            meta={meta}
            query={query}
            onQueryChange={setQuery}
            loading={loading}
            searchPlaceholder={t.roles.searchPlaceholder}
            emptyText={loadError ? t.roles.error.roles : t.roles.empty}
            filters={
              <label className="flex flex-col gap-1 text-sm">
                {t.roles.scopeFilter}
                <select
                  className={`${INPUT} w-auto`}
                  value={scopeFilter}
                  onChange={(e) => {
                    setScopeFilter(e.target.value);
                    setQuery((q) => ({ ...q, page: 1 }));
                  }}
                >
                  <option value="">{t.roles.all}</option>
                  <option value="ALL">{t.roles.scope.ALL}</option>
                  <option value="ASSIGNED">{t.roles.scope.ASSIGNED}</option>
                </select>
              </label>
            }
          />
        ) : catalog ? (
          <MatrixTab catalog={catalog} roles={allRoles} />
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">{loadError ? t.roles.noCatalog : t.common.loading}</p>
        )}
      </div>

      {dialog?.kind === 'create' && catalog && <RoleFormDialog role={null} catalog={catalog} canEdit={canManage} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === 'open' && catalog && (
        <RoleFormDialog role={dialog.role} catalog={catalog} canEdit={canManage} onClose={() => setDialog(null)} onSaved={done} />
      )}
      {dialog?.kind === 'delete' && <DeleteRoleDialog role={dialog.role} onClose={() => setDialog(null)} onDeleted={done} />}
    </section>
  );
}
