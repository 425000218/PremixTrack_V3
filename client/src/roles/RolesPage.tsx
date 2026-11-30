// Màn hình "Phân quyền" (F01c, US-ADM-04, UF-12): danh sách vai trò (phân trang, sắp xếp, lọc phạm vi, tìm), ma trận quyền
// vai trò × quyền (chỉ xem), tạo / sửa / xóa vai trò. Nút ẩn theo quyền chỉ để gọn giao diện; server kiểm lại mọi thao tác
// (role.manage, ADMIN khóa A4, mã quyền A1). Đổi quyền có hiệu lực ở request kế tiếp của người dùng thuộc vai trò (A6).
import { StickyTableFrame } from '../ui/StickyTableFrame';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { Button } from '../ui/Button';
import { Eye, Factory, Globe, KeyRound, LayoutGrid, Pencil, ShieldCheck, Trash2 } from 'lucide-react';
import { RoleChip } from '../ui/RoleChip';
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

// Ma trận quyền chỉ xem (AC-ADM-04.11): tiêu đề cột vai trò dính trên (CSS của StickyTableFrame), cột tên quyền dính trái,
// ô giao hai chiều dính cả hai (z-30, trên ô tiêu đề z-20 và ô ghim thân z-10). Mỗi nhóm quyền có dòng tiêu đề kèm số quyền;
// tiêu đề cột vai trò có chip mã và số quyền vai trò đang có. Ô có/không có quyền: biểu tượng khác hình + aria-label đọc được + tooltip.
function MatrixTab({ catalog, roles }: { catalog: PermissionCatalog; roles: RoleView[] }) {
  const { t, fmt } = useI18n();
  const codes = new Set(catalog.permissions.map((p) => p.code));
  return (
    <StickyTableFrame className="relative rounded-card border border-line" tabIndex={0} role="region" aria-label={t.roles.matrix.regionLabel}>
      <table className="w-full min-w-max text-left text-sm">
        <thead className="bg-primary-tint text-primary">
          <tr>
            <th scope="col" className="sticky left-0 z-30 border-r border-line bg-primary-tint px-3 py-2 align-bottom font-semibold">
              {t.roles.matrix.permission}
            </th>
            {roles.map((r) => (
              <th key={r.roleCode} scope="col" className="bg-primary-tint px-2 py-2 text-center align-bottom font-semibold" title={`${r.roleName} (${r.roleCode})`}>
                <RoleChip roleCode={r.roleCode}>{r.roleCode}</RoleChip>
                <span className="mt-1 block text-xs font-normal tabular-nums text-fg-muted">
                  {t.roles.matrix.roleCount(fmt.int(r.permissions.filter((c) => codes.has(c)).length), fmt.int(codes.size))}
                </span>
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
    </StickyTableFrame>
  );
}

function MatrixGroup(props: { label: string; permissions: PermissionCatalog['permissions']; roles: RoleView[] }) {
  const { t, fmt } = useI18n();
  const m = t.roles.matrix;
  return (
    <>
      <tr className="border-t border-line bg-primary-soft">
        <th scope="rowgroup" colSpan={props.roles.length + 1} className="px-0 py-1.5 text-left text-xs font-bold uppercase tracking-wide text-primary">
          {/* Nhãn nhóm dính trái để khi cuộn ngang vẫn thấy đang ở nhóm nào. */}
          <span className="sticky left-0 inline-flex items-center gap-2 px-3">
            {props.label}
            <span className="rounded-chip border border-primary px-1.5 font-semibold normal-case tracking-normal tabular-nums">{m.groupCount(fmt.int(props.permissions.length))}</span>
          </span>
        </th>
      </tr>
      {props.permissions.map((p) => (
        <tr key={p.code} className="border-t border-line hover:bg-primary-tint">
          <th scope="row" title={p.code} className="sticky left-0 z-10 w-56 min-w-40 max-w-56 whitespace-normal border-r border-line bg-surface px-3 py-1.5 text-left font-normal max-md:w-40">
            {p.label} <code className="block break-all text-xs text-fg-muted">{p.code}</code>
          </th>
          {props.roles.map((r) => {
            const on = r.permissions.includes(p.code);
            const text = `${r.roleCode} · ${p.label}: ${on ? m.granted : m.notGranted}`;
            return (
              <td key={r.roleCode} className="px-2 py-1.5 text-center">
                <span
                  role="img"
                  aria-label={text}
                  title={text}
                  className={`inline-flex size-6 items-center justify-center rounded-chip border ${on ? 'border-success bg-success-soft text-success-soft-fg' : 'border-transparent text-fg-muted'}`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d={on ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 12h10'} />
                  </svg>
                </span>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

// Chip phạm vi: cùng màu trung tính, phân biệt bằng biểu tượng + chữ (Globe: mọi nhà máy, Factory: chỉ nhà máy được gán).
function ScopeChip({ scope, label }: { scope: RoleView['factoryScope']; label: string }) {
  const Icon = scope === 'ALL' ? Globe : Factory;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-chip border border-line-strong bg-surface-muted px-2 py-0.5 text-xs font-medium text-fg">
      <Icon aria-hidden="true" className="size-3 shrink-0" />
      {label}
    </span>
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

  // Nút biểu tượng ở cột Thao tác (AC-ADM-04.10): nhãn đầy đủ ở aria-label (kèm mã vai trò) + title. Xóa dùng `ghostDanger`, vẫn qua hộp xác nhận.
  const iconAction = (r: RoleView, label: string, Icon: typeof Pencil, onClick: () => void, danger = false) => (
    <Button size="sm" variant={danger ? 'ghostDanger' : 'ghost'} className="px-1.5!" aria-label={t.roles.actionAria(label, r.roleCode)} title={label} onClick={onClick}>
      <Icon aria-hidden="true" className="size-4" />
    </Button>
  );
  /** Vai trò hệ thống (kể cả ADMIN) hoặc người không có role.manage: chỉ xem, không xóa (server vẫn chặn, A4). */
  const editable = (r: RoleView) => canManage && !r.isSystem;

  const columns: Column<RoleView>[] = [
    {
      key: 'roleCode',
      label: t.roles.col.code,
      sortKey: 'roleCode',
      render: (r) => (
        <RoleChip roleCode={r.roleCode} title={r.roleName}>
          {r.roleCode}
        </RoleChip>
      ),
    },
    {
      key: 'roleName',
      label: t.roles.col.name,
      sortKey: 'roleName',
      render: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2 font-medium">
            <span className="truncate">{r.roleName}</span>
            {r.isSystem && <StatusChip tone="info">{t.roles.system}</StatusChip>}
          </div>
          {r.description && (
            <div className="max-w-80 truncate text-xs text-fg-muted" title={r.description}>
              {r.description}
            </div>
          )}
        </div>
      ),
    },
    { key: 'factoryScope', label: t.roles.col.scope, sortKey: 'factoryScope', render: (r) => <ScopeChip scope={r.factoryScope} label={t.roles.scope[r.factoryScope]} /> },
    { key: 'permissions', label: t.roles.col.permissionCount, className: 'text-right tabular-nums', render: (r) => fmt.int(r.permissions.length) },
    { key: 'userCount', label: t.roles.col.userCount, sortKey: 'userCount', className: 'text-right tabular-nums', render: (r) => fmt.int(r.userCount) },
    {
      key: 'actions',
      label: t.roles.col.actions,
      render: (r) => (
        <div className="flex flex-nowrap items-center gap-0.5">
          {editable(r)
            ? iconAction(r, t.roles.edit, Pencil, () => setDialog({ kind: 'open', role: r }))
            : iconAction(r, t.roles.view, Eye, () => setDialog({ kind: 'open', role: r }))}
          {editable(r) && iconAction(r, t.roles.delete, Trash2, () => setDialog({ kind: 'delete', role: r }), true)}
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

      {catalog && meta && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="roles-stats">
          <StatCard icon={ShieldCheck} label={t.roles.stat.roles} value={fmt.int(meta.totalItems)} hint={t.roles.stat.rolesHint} />
          <StatCard icon={KeyRound} label={t.roles.stat.permissions} value={fmt.int(catalog.permissions.length)} />
          <StatCard icon={LayoutGrid} label={t.roles.stat.permissionGroups} value={fmt.int(catalog.groups.length)} />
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
