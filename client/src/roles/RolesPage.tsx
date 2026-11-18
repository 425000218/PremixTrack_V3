// Màn hình "Phân quyền" (F01c, US-ADM-04, UF-12): danh sách vai trò (phân trang, sắp xếp, lọc phạm vi, tìm), ma trận quyền
// vai trò × quyền (chỉ xem), tạo / sửa / xóa vai trò. Nút ẩn theo quyền chỉ để gọn giao diện; server kiểm lại mọi thao tác
// (role.manage, ADMIN khóa A4, mã quyền A1). Đổi quyền có hiệu lực ở request kế tiếp của người dùng thuộc vai trò (A6).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { Button } from '../ui/Button';
import { KeyRound, ShieldCheck, Users } from 'lucide-react';
import { Card } from '../ui/Card';
import { StatCard } from '../ui/StatCard';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Field, Select } from '../ui/Field';
import { StatusChip } from '../ui/StatusChip';
import { TabPanel, Tabs } from '../ui/Tabs';
import { ALERT_ERROR, ALERT_OK } from '../ui/styles';
import { DeleteRoleDialog, RoleFormDialog } from './RoleDialogs';
import * as api from './rolesApi';
import type { PermissionCatalog, RoleView } from './rolesApi';

type DialogState = { kind: 'create' } | { kind: 'open'; role: RoleView } | { kind: 'delete'; role: RoleView };
type Message = { kind: 'ok' | 'error'; text: string };
type Tab = 'roles' | 'matrix';

function MatrixTab({ catalog, roles }: { catalog: PermissionCatalog; roles: RoleView[] }) {
  const { t } = useI18n();
  return (
    <div className="relative overflow-x-auto rounded-card border border-line" tabIndex={0} role="region" aria-label={t.roles.matrix.regionLabel}>
      <table className="w-full min-w-max text-left text-sm">
        <thead className="bg-primary-tint text-primary">
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-primary-tint px-3 py-2 font-semibold">
              {t.roles.matrix.permission}
            </th>
            {roles.map((r) => (
              <th key={r.roleCode} scope="col" className="px-3 py-2 text-center font-semibold" title={r.roleName}>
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
      <tr className="border-t border-line bg-primary-soft">
        <th scope="rowgroup" colSpan={props.roles.length + 1} className="px-3 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-primary">
          {props.label}
        </th>
      </tr>
      {props.permissions.map((p) => (
        <tr key={p.code} className="border-t border-line">
          <th scope="row" className="sticky left-0 z-10 w-56 min-w-40 max-w-56 whitespace-normal border-r border-line bg-surface px-3 py-1.5 text-left font-normal max-md:w-40">
            {p.label} <code className="block break-all text-xs text-fg-muted">{p.code}</code>
          </th>
          {props.roles.map((r) => {
            const on = r.permissions.includes(p.code);
            return (
              <td key={r.roleCode} className="px-3 py-1.5 text-center">
                <span className={`inline-flex items-center justify-center ${on ? 'text-success-soft-fg' : 'text-fg-muted'}`}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d={on ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 12h10'} />
                  </svg>
                  <span className="sr-only">{on ? t.roles.matrix.granted : t.roles.matrix.notGranted}</span>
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
          {r.isSystem && <StatusChip tone="info" className="ml-2">{t.roles.system}</StatusChip>}
          {r.description && <div className="text-xs text-fg-muted">{r.description}</div>}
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
          <Button size="sm" onClick={() => setDialog({ kind: 'open', role: r })}>
            {canManage && !r.isSystem ? t.roles.edit : t.roles.view}
          </Button>
          {canManage && !r.isSystem && (
            <Button size="sm" variant="danger" onClick={() => setDialog({ kind: 'delete', role: r })}>
              {t.roles.delete}
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        title={t.roles.title}
        subtitle={t.roles.subtitle}
        actions={
          canManage && catalog ? (
            <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}>
              {t.roles.createAction}
            </Button>
          ) : undefined
        }
      />

      {message && (
        <p role="status" className={ALERT_OK}>
          {localizeApiMessage(message.text)}
        </p>
      )}
      {loadError && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(loadError)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>
            {t.roles.retry}
          </Button>
        </div>
      )}

      {catalog && allRoles.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="roles-stats">
          <StatCard icon={ShieldCheck} label={t.roles.stat.roles} value={fmt.int(allRoles.length)} />
          <StatCard icon={KeyRound} label={t.roles.stat.permissions} value={fmt.int(catalog.permissions.length)} hint={`${catalog.groups.length} ${t.roles.stat.permissionGroups}`} />
          <StatCard icon={Users} label={t.roles.stat.assignments} value={fmt.int(allRoles.reduce((n, r) => n + r.userCount, 0))} hint={t.roles.stat.assignmentsHint} />
        </div>
      )}

      <Tabs<Tab>
        label={t.roles.tab.group}
        idPrefix="roles"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'roles', label: t.roles.tab.roles },
          { id: 'matrix', label: t.roles.tab.matrix },
        ]}
      />

      <TabPanel idPrefix="roles" id={tab}>
        <Card title={tab === 'roles' ? t.roles.tab.roles : t.roles.tab.matrix} band bodyClassName="p-4">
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
              <Field label={t.roles.scopeFilter}>
                {(c) => (
                  <Select
                    {...c}
                    className="w-auto"
                    value={scopeFilter}
                    onChange={(e) => {
                      setScopeFilter(e.target.value);
                      setQuery((q) => ({ ...q, page: 1 }));
                    }}
                  >
                    <option value="">{t.roles.all}</option>
                    <option value="ALL">{t.roles.scope.ALL}</option>
                    <option value="ASSIGNED">{t.roles.scope.ASSIGNED}</option>
                  </Select>
                )}
              </Field>
            }
          />
        ) : catalog ? (
          <MatrixTab catalog={catalog} roles={allRoles} />
        ) : (
          <p className="text-sm text-fg-muted">{loadError ? t.roles.noCatalog : t.common.loading}</p>
        )}
        </Card>
      </TabPanel>

      {dialog?.kind === 'create' && catalog && <RoleFormDialog role={null} catalog={catalog} canEdit={canManage} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === 'open' && catalog && (
        <RoleFormDialog role={dialog.role} catalog={catalog} canEdit={canManage} onClose={() => setDialog(null)} onSaved={done} />
      )}
      {dialog?.kind === 'delete' && <DeleteRoleDialog role={dialog.role} onClose={() => setDialog(null)} onDeleted={done} />}
    </section>
  );
}
