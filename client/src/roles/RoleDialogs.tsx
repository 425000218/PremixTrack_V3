// Hộp thoại của màn hình Phân quyền (F01c): tạo / sửa / xem vai trò kèm ma trận quyền theo nhóm, xóa vai trò.
// Kiểm ở giao diện chỉ để báo sớm (bắt buộc, mẫu mã A2); server kiểm lại mọi quy tắc (A1 → A4).
import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError , localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { ALERT_WARN, BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import * as api from './rolesApi';
import type { PermissionCatalog, RoleView } from './rolesApi';

const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,29}$/;

/** Lỗi API → chữ hiển thị: thông báo chung + từng trường (details). 401 do AuthProvider xử lý. */
export function errorText(err: unknown, fallback: string): string | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null;
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    return details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
  }
  return fallback;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
      {hint && <span className="text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

/** Ma trận quyền của MỘT vai trò: nhóm → các mã, tick để cấp. `readOnly` cho vai trò ADMIN (bộ cố định, A4). */
function PermissionPicker(props: { catalog: PermissionCatalog; selected: string[]; readOnly: boolean; onChange(codes: string[]): void }) {
  const { catalog, selected, readOnly } = props;
  const { t } = useI18n();
  const toggle = (code: string, on: boolean) => props.onChange(on ? [...selected, code] : selected.filter((c) => c !== code));
  return (
    <div className="flex max-h-80 flex-col gap-3 overflow-y-auto rounded border border-slate-200 p-3 dark:border-slate-800">
      {catalog.groups.map((g) => {
        const items = catalog.permissions.filter((p) => p.group === g.group);
        const allOn = items.every((p) => selected.includes(p.code));
        return (
          <fieldset key={g.group} className="flex flex-col gap-1">
            <legend className="flex w-full items-center justify-between gap-2 text-sm font-semibold">
              {g.label}
              {!readOnly && (
                <button
                  type="button"
                  className="text-xs font-normal text-sky-700 hover:underline dark:text-sky-400"
                  onClick={() => props.onChange(allOn ? selected.filter((c) => !items.some((p) => p.code === c)) : [...new Set([...selected, ...items.map((p) => p.code)])])}
                >
                  {allOn ? t.roles.form.clearGroup : t.roles.form.selectGroup}
                </button>
              )}
            </legend>
            {items.map((p) => (
              <label key={p.code} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" disabled={readOnly} checked={selected.includes(p.code)} onChange={(e) => toggle(p.code, e.target.checked)} />
                <span>
                  {p.label} <code className="text-xs text-slate-500 dark:text-slate-400">{p.code}</code>
                </span>
              </label>
            ))}
          </fieldset>
        );
      })}
    </div>
  );
}

export function RoleFormDialog(props: {
  /** null = tạo vai trò mới. */
  role: RoleView | null;
  catalog: PermissionCatalog;
  /** false: chỉ xem (không có role.manage, hoặc vai trò ADMIN). */
  canEdit: boolean;
  onClose(): void;
  onSaved(message: string): void;
}) {
  const { role, catalog } = props;
  const { t, fmt } = useI18n();
  const creating = role === null;
  const locked = role?.isSystem === true;
  const readOnly = !props.canEdit || locked;
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState(role?.roleName ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [scope, setScope] = useState<'ALL' | 'ASSIGNED'>(role?.factoryScope ?? 'ASSIGNED');
  const [permissions, setPermissions] = useState<string[]>(role?.permissions ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (readOnly) return;
    if (creating && !ROLE_CODE_PATTERN.test(roleCode)) return setError(t.roles.form.badCode);
    if (!roleName.trim()) return setError(t.roles.form.needName);
    setBusy(true);
    setError(null);
    try {
      const input = { roleName: roleName.trim(), description: description.trim() || null, factoryScope: scope, permissions };
      if (creating) {
        const saved = await api.createRole({ ...input, roleCode });
        props.onSaved(t.roles.form.created(saved.roleCode));
      } else {
        const saved = await api.updateRole(role.roleCode, input);
        props.onSaved(t.roles.form.saved(saved.roleCode));
      }
    } catch (err) {
      const text = errorText(err, t.roles.form.failed);
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  const title = creating ? t.roles.form.createTitle : readOnly ? t.roles.form.viewTitle(role.roleCode) : t.roles.form.editTitle(role.roleCode);
  return (
    <Dialog title={title} onClose={props.onClose} wide>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {locked && <p className={ALERT_WARN}>{t.roles.form.adminLocked}</p>}
        {creating && (
          <Field label={t.roles.form.code} hint={t.roles.form.codeHint}>
            <input className={INPUT} autoFocus autoComplete="off" value={roleCode} onChange={(e) => setRoleCode(e.target.value.toUpperCase())} />
          </Field>
        )}
        <Field label={t.roles.form.name}>
          <input className={INPUT} autoFocus={!creating} disabled={readOnly} maxLength={100} value={roleName} onChange={(e) => setRoleName(e.target.value)} />
        </Field>
        <Field label={t.roles.form.description}>
          <input className={INPUT} disabled={readOnly} maxLength={250} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label={t.roles.form.factoryScope} hint={scope === 'ASSIGNED' ? t.roles.form.assignedHint : undefined}>
          <select className={INPUT} disabled={readOnly} value={scope} onChange={(e) => setScope(e.target.value as 'ALL' | 'ASSIGNED')}>
            <option value="ALL">{t.roles.scope.ALL}</option>
            <option value="ASSIGNED">{t.roles.scope.ASSIGNED}</option>
          </select>
        </Field>
        <div className="flex flex-col gap-1 text-sm">
          <span>{t.roles.form.permissions(fmt.int(permissions.length), fmt.int(catalog.permissions.length))}</span>
          <PermissionPicker catalog={catalog} selected={permissions} readOnly={readOnly} onChange={setPermissions} />
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {localizeApiMessage(error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onClose} className={BUTTON}>
            {readOnly ? t.roles.form.close : t.roles.form.cancel}
          </button>
          {!readOnly && (
            <button type="submit" disabled={busy} className={BUTTON_PRIMARY}>
              {busy ? t.roles.form.saving : t.roles.form.save}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export function DeleteRoleDialog(props: { role: RoleView; onClose(): void; onDeleted(message: string): void }) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.deleteRole(props.role.roleCode);
      props.onDeleted(t.roles.deleteDialog.done(props.role.roleCode));
    } catch (err) {
      const text = errorText(err, t.roles.deleteDialog.failed);
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.roles.deleteDialog.title(props.role.roleCode)} onClose={props.onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-sm">
          {t.roles.deleteDialog.questionBefore} <strong>{props.role.roleName}</strong> {t.roles.deleteDialog.questionAfter}
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {localizeApiMessage(error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onClose} className={BUTTON}>
            {t.roles.deleteDialog.cancel}
          </button>
          <button type="submit" disabled={busy} className={BUTTON_DANGER}>
            {busy ? t.roles.deleteDialog.deleting : t.roles.deleteDialog.submit}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
