// Màn hình "Tài khoản" (F01b, plan TASK-B02): danh sách có phân trang, sắp xếp, lọc vai trò / trạng thái / nhà máy, tìm;
// tạo, sửa, khóa, gán nhà máy, đặt lại mật khẩu, xóa. Nút ẩn theo quyền chỉ để gọn giao diện; server kiểm lại mọi thao tác
// (quyền, A7, không tự thao tác trên tài khoản mình).
import { Factory, KeyRound, Pencil, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Field, Select } from '../ui/Field';
import { StatusChip } from '../ui/StatusChip';
import { ALERT_ERROR, ALERT_OK } from '../ui/styles';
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

// Chip vai trò (AC-ADM-01.5): bốn vai trò gốc mỗi vai một màu nền nhạt theo token, vai trò tự tạo ở "Phân quyền" dùng màu trung tính.
// Chỉ để nhận diện nhanh; chữ trong chip là tên vai trò do server trả, mã vai trò ở tooltip, nên không phân biệt chỉ bằng màu.
const ROLE_CHIP: Record<string, string> = {
  ADMIN: 'border-primary bg-primary-tint text-primary',
  PLANNER: 'border-info bg-info-soft text-info-soft-fg',
  FACTORY: 'border-success bg-success-soft text-success-soft-fg',
};
const ROLE_CHIP_OTHER = 'border-line-strong bg-surface-muted text-fg';

/** Chữ cái đầu cho avatar: cùng cách với avatar ở thanh trên (layout/UserMenu.tsx: ký tự đầu họ tên); họ tên rỗng thì lấy tên đăng nhập. */
function initialOf(u: Pick<UserAccount, 'fullName' | 'username'>): string {
  return (u.fullName.trim() || u.username).charAt(0).toUpperCase();
}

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

  // Nút biểu tượng ở cột Thao tác (AC-ADM-01.5): nhãn đầy đủ ở aria-label + title (tooltip), kèm tên đăng nhập để trình đọc màn hình phân biệt dòng.
  // Thao tác nguy hiểm (Đặt lại mật khẩu, Xóa) dùng `ghostDanger`: vẫn đỏ cảnh báo, vẫn qua hộp xác nhận như trước.
  const iconAction = (u: UserAccount, label: string, Icon: typeof Pencil, onClick: () => void, danger = false) => {
    const full = t.users.actionAria(label, u.username);
    return (
      <Button size="sm" variant={danger ? 'ghostDanger' : 'ghost'} className="px-1.5!" aria-label={full} title={label} onClick={onClick}>
        <Icon aria-hidden="true" className="size-4" />
      </Button>
    );
  };

  const columns: Column<UserAccount>[] = [
    {
      // Ô người dùng gộp (kiểu FE gọn hơn): avatar chữ cái đầu, họ tên, dòng phụ tên đăng nhập · email. Sắp xếp theo tên đăng nhập hoặc họ tên.
      key: 'user',
      label: t.users.col.user,
      sortKey: 'username',
      altSorts: [{ sortKey: 'fullName', label: t.users.col.fullName }],
      render: (u) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`flex size-8 shrink-0 items-center justify-center rounded-pill text-sm font-bold ${u.isActive ? 'bg-primary-tint text-primary' : 'bg-surface-muted text-fg-muted'}`}
          >
            {initialOf(u)}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-medium">
              <span className="truncate">{u.fullName}</span>
              {isSelf(u) && <span className="shrink-0 rounded-chip border border-line-strong px-1 text-xs font-normal text-fg-muted">{t.users.you}</span>}
            </div>
            <div className="max-w-64 truncate text-xs text-fg-muted" title={u.email ? `${u.username} · ${u.email}` : u.username}>
              <span className="font-mono">{u.username}</span>
              {u.email && ` · ${u.email}`}
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'role',
      label: t.users.col.role,
      sortKey: 'role',
      render: (u) => (
        <span title={`${u.roleName} (${u.role})`} className={`inline-block whitespace-nowrap rounded-chip border px-2 py-0.5 text-xs font-medium ${ROLE_CHIP[u.role] ?? ROLE_CHIP_OTHER}`}>
          {u.roleName}
        </span>
      ),
    },
    {
      key: 'factories',
      label: t.users.col.factories,
      render: (u) =>
        u.factoryScope === 'ALL' ? (
          <span className="whitespace-nowrap text-xs text-fg-muted">{t.users.allFactories}</span>
        ) : u.factoryIds.length === 0 ? (
          <StatusChip tone="warning">{t.users.unassigned}</StatusChip>
        ) : (
          <span className="flex flex-wrap gap-1">
            {u.factoryIds.map((id) => (
              <span key={id} className="whitespace-nowrap rounded-chip border border-line-strong bg-surface-muted px-1.5 text-xs font-medium">
                {factoryLabel.get(id) ?? `#${id}`}
              </span>
            ))}
          </span>
        ),
    },
    {
      key: 'isActive',
      label: t.users.col.status,
      sortKey: 'isActive',
      render: (u) => <StatusChip tone={u.isActive ? 'success' : 'neutral'}>{u.isActive ? t.users.active : t.users.locked}</StatusChip>,
    },
    {
      key: 'actions',
      label: t.users.col.actions,
      render: (u) => (
        <div className="flex flex-nowrap items-center gap-0.5">
          {can(me, 'user.update') && canTouch(u) && (
            <>
              {iconAction(u, t.users.action.edit, Pencil, () => setDialog({ kind: 'edit', user: u }))}
              {iconAction(u, t.users.action.assignFactories, Factory, () => setDialog({ kind: 'factories', user: u }))}
              {!isSelf(u) && iconAction(u, t.users.action.resetPassword, KeyRound, () => setDialog({ kind: 'password', user: u }), true)}
            </>
          )}
          {can(me, 'user.delete') && canTouch(u) && !isSelf(u) && iconAction(u, t.users.action.delete, Trash2, () => setDialog({ kind: 'delete', user: u }), true)}
        </div>
      ),
    },
  ];

  const filterSelect = (label: string, value: string, onChange: (v: string) => void, options: [string, string][]) => (
    <Field label={label}>
      {(c) => (
        <Select
          {...c}
          className="w-auto"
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
        </Select>
      )}
    </Field>
  );

  return (
    <section className="flex flex-col gap-4">
      <PageHeader
        title={t.users.title}
        subtitle={t.users.subtitle}
        actions={can(me, 'user.create') ? <Button variant="primary" onClick={() => setDialog({ kind: 'create' })}>{t.users.createAction}</Button> : undefined}
      />

      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'ok' ? ALERT_OK : ALERT_ERROR}>
          {localizeApiMessage(message.text)}
        </p>
      )}

      <Card title={t.users.section} band bodyClassName="p-4">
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
      </Card>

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
