// Hộp thoại của màn hình Tài khoản (F01b): tạo / sửa, gán nhà máy, đặt lại mật khẩu, xóa.
// Kiểm ở giao diện chỉ để báo sớm (bắt buộc, ≥ 8 ký tự, nhập lại khớp — AC-T40.07); server kiểm lại mọi quy tắc.
import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError , localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import * as api from './usersApi';
import type { FactoryOption, RoleOption, UserAccount } from './usersApi';

const MIN_PASSWORD_LENGTH = 8;

/** Lỗi API → chữ hiển thị: thông báo chung + từng trường (details). 401 do AuthProvider xử lý. */
function errorText(err: unknown, fallback: string): string | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null;
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    return details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
  }
  return fallback;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {localizeApiMessage(text)}
    </p>
  ) : null;
}

function Actions({ onClose, busy, submitLabel, danger = false }: { onClose(): void; busy: boolean; submitLabel: string; danger?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className={BUTTON}>
        {t.users.dialog.cancel}
      </button>
      <button type="submit" disabled={busy} className={danger ? BUTTON_DANGER : BUTTON_PRIMARY}>
        {busy ? t.users.dialog.saving : submitLabel}
      </button>
    </div>
  );
}

function FactoryChecklist({ factories, selected, onChange }: { factories: FactoryOption[]; selected: number[]; onChange(ids: number[]): void }) {
  const { t } = useI18n();
  if (factories.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">{t.users.dialog.noFactories}</p>;
  return (
    <div className="grid max-h-48 grid-cols-1 gap-1 overflow-y-auto rounded border border-slate-200 p-2 sm:grid-cols-2 dark:border-slate-800">
      {factories.map((f) => (
        <label key={f.factoryId} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={selected.includes(f.factoryId)}
            onChange={(e) => onChange(e.target.checked ? [...selected, f.factoryId] : selected.filter((id) => id !== f.factoryId))}
          />
          {f.factoryCode}
          {f.factoryName ? ` · ${f.factoryName}` : ''}
          {!f.isActive && <span className="text-xs text-slate-500">{t.users.dialog.inactiveFactory}</span>}
        </label>
      ))}
    </div>
  );
}

export function UserFormDialog(props: {
  user: UserAccount | null;
  roles: RoleOption[];
  factories: FactoryOption[];
  /** Người đang đăng nhập có vai trò ADMIN (A7: chỉ ADMIN được chọn vai trò ADMIN). */
  actorIsAdmin: boolean;
  onClose(): void;
  onSaved(user: UserAccount, message: string): void;
}) {
  const { user, roles, factories } = props;
  const { t } = useI18n();
  const creating = user === null;
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [role, setRole] = useState(user?.role ?? '');
  const [isActive, setIsActive] = useState(user?.isActive ?? true);
  const [factoryIds, setFactoryIds] = useState<number[]>([]);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedRole = roles.find((r) => r.roleCode === role);
  const needsFactories = creating && selectedRole?.factoryScope === 'ASSIGNED';
  const roleChoices = roles.filter((r) => props.actorIsAdmin || r.roleCode !== 'ADMIN' || r.roleCode === user?.role);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (creating && !username.trim()) return setError(t.users.form.needUsername);
    if (!fullName.trim()) return setError(t.users.form.needFullName);
    if (!role) return setError(t.users.form.needRole);
    if (needsFactories && factoryIds.length === 0) return setError(t.users.form.needFactories);
    if (creating && password.length < MIN_PASSWORD_LENGTH) return setError(t.users.dialog.passwordTooShortTemp(MIN_PASSWORD_LENGTH));
    if (creating && password !== confirm) return setError(t.users.dialog.passwordMismatch);
    setBusy(true);
    setError(null);
    try {
      const base = { fullName: fullName.trim(), email: email.trim() || null, role };
      const saved = creating
        ? await api.createUser({ ...base, username: username.trim(), factoryIds: needsFactories ? factoryIds : [], password })
        : await api.updateUser(user.userId, { ...base, isActive });
      props.onSaved(saved, creating ? t.users.form.created(saved.username) : t.users.form.saved(saved.username));
    } catch (err) {
      const text = errorText(err, t.users.form.failed);
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={creating ? t.users.form.createTitle : t.users.form.editTitle(user.username)} onClose={props.onClose} wide>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {creating && (
          <Field label={t.users.form.username}>
            <input className={INPUT} autoFocus autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
        )}
        <Field label={t.users.form.fullName}>
          <input className={INPUT} autoFocus={!creating} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label={t.users.form.email}>
          <input className={INPUT} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label={t.users.form.role}>
          <select className={INPUT} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">{t.users.form.pickRole}</option>
            {roleChoices.map((r) => (
              <option key={r.roleCode} value={r.roleCode}>
                {t.users.form.roleOption(r.roleName, r.roleCode, r.factoryScope === 'ALL' ? t.users.form.scopeAll : t.users.form.scopeAssigned)}
              </option>
            ))}
          </select>
        </Field>
        {needsFactories && (
          <div className="flex flex-col gap-1 text-sm">
            {t.users.form.assignedFactories}
            <FactoryChecklist factories={factories} selected={factoryIds} onChange={setFactoryIds} />
          </div>
        )}
        {!creating && selectedRole?.factoryScope === 'ASSIGNED' && user.factoryIds.length === 0 && (
          <p className="text-sm text-amber-700 dark:text-amber-400">{t.users.form.noFactoriesYet}</p>
        )}
        {!creating && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            {t.users.form.isActive}
          </label>
        )}
        {creating && (
          <>
            <Field label={t.users.form.tempPassword(MIN_PASSWORD_LENGTH)}>
              <input className={INPUT} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label={t.users.form.confirmTempPassword}>
              <input className={INPUT} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </>
        )}
        <ErrorLine text={error} />
        <Actions onClose={props.onClose} busy={busy} submitLabel={creating ? t.users.form.createTitle : t.users.dialog.save} />
      </form>
    </Dialog>
  );
}

export function FactoriesDialog(props: { user: UserAccount; factories: FactoryOption[]; onClose(): void; onSaved(user: UserAccount, message: string): void }) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<number[]>(props.user.factoryIds);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const assigned = props.user.factoryScope === 'ASSIGNED';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (assigned && selected.length === 0) return setError(t.users.factoriesDialog.needOne);
    setBusy(true);
    setError(null);
    try {
      const saved = await api.setUserFactories(props.user.userId, selected);
      props.onSaved(saved, t.users.factoriesDialog.done(saved.username));
    } catch (err) {
      const text = errorText(err, t.users.factoriesDialog.failed);
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.users.factoriesDialog.title(props.user.username)} onClose={props.onClose} wide>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {!assigned && <p className="text-sm text-slate-500 dark:text-slate-400">{t.users.factoriesDialog.allScopeNote}</p>}
        <FactoryChecklist factories={props.factories} selected={selected} onChange={setSelected} />
        <ErrorLine text={error} />
        <Actions onClose={props.onClose} busy={busy} submitLabel={t.users.dialog.save} />
      </form>
    </Dialog>
  );
}

export function ResetPasswordDialog(props: { user: UserAccount; onClose(): void; onDone(message: string): void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    // AC-T40.07: sai ở đây thì không gọi API.
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t.users.dialog.passwordTooShortNew(MIN_PASSWORD_LENGTH));
    if (password !== confirm) return setError(t.users.dialog.passwordMismatch);
    setBusy(true);
    setError(null);
    try {
      await api.resetUserPassword(props.user.userId, password);
      props.onDone(t.users.resetDialog.done(props.user.username));
    } catch (err) {
      const text = errorText(err, t.users.resetDialog.failed);
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.users.resetDialog.title(props.user.username)} onClose={props.onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Field label={t.users.resetDialog.newPassword(MIN_PASSWORD_LENGTH)}>
          <input className={INPUT} type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label={t.users.resetDialog.confirm}>
          <input className={INPUT} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <ErrorLine text={error} />
        <Actions onClose={props.onClose} busy={busy} submitLabel={t.users.resetDialog.submit} />
      </form>
    </Dialog>
  );
}

export function DeleteUserDialog(props: {
  user: UserAccount;
  /** Có quyền user.update: hiện nút "Khóa tài khoản" khi xóa bị từ chối vì đã có dữ liệu. */
  canLock: boolean;
  onClose(): void;
  onDeleted(message: string): void;
  onLock(): void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(props.user.userId);
      props.onDeleted(t.users.deleteDialog.done(props.user.username));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(err.message);
        setUsage(err.details.map((d) => d.message));
      } else {
        const text = errorText(err, t.users.deleteDialog.failed);
        if (text) setError(text);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.users.deleteDialog.title(props.user.username)} onClose={props.onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {usage === null ? (
          <p className="text-sm">{t.users.deleteDialog.warning}</p>
        ) : (
          <div className="flex flex-col gap-2 text-sm">
            <p role="alert" className="text-red-700 dark:text-red-400">
              {localizeApiMessage(error)}
            </p>
            <ul className="list-disc pl-5">
              {usage.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </div>
        )}
        {usage === null && <ErrorLine text={error} />}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={props.onClose} className={BUTTON}>
            {t.users.dialog.close}
          </button>
          {usage !== null ? (
            props.canLock && props.user.isActive && (
              <button type="button" onClick={props.onLock} className={BUTTON_PRIMARY}>
                {t.users.deleteDialog.lock}
              </button>
            )
          ) : (
            <button type="submit" disabled={busy} className={BUTTON_DANGER}>
              {busy ? t.users.deleteDialog.deleting : t.users.deleteDialog.submit}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
