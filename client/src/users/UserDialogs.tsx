// Hộp thoại của màn hình Tài khoản (F01b): tạo / sửa, gán nhà máy, đặt lại mật khẩu, xóa.
// Kiểm ở giao diện chỉ để báo sớm (bắt buộc, ≥ 8 ký tự, nhập lại khớp — AC-T40.07); server kiểm lại mọi quy tắc.
import { useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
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
      {text}
    </p>
  ) : null;
}

function Actions({ onClose, busy, submitLabel, danger = false }: { onClose(): void; busy: boolean; submitLabel: string; danger?: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onClose} className={BUTTON}>
        Hủy
      </button>
      <button type="submit" disabled={busy} className={danger ? BUTTON_DANGER : BUTTON_PRIMARY}>
        {busy ? 'Đang lưu…' : submitLabel}
      </button>
    </div>
  );
}

function FactoryChecklist({ factories, selected, onChange }: { factories: FactoryOption[]; selected: number[]; onChange(ids: number[]): void }) {
  if (factories.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có nhà máy trong danh mục.</p>;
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
          {!f.isActive && <span className="text-xs text-slate-500">(ngưng)</span>}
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
    if (creating && !username.trim()) return setError('Nhập tên đăng nhập');
    if (!fullName.trim()) return setError('Nhập họ tên');
    if (!role) return setError('Chọn vai trò');
    if (needsFactories && factoryIds.length === 0) return setError('Vai trò này chỉ thấy nhà máy được gán: chọn ít nhất một nhà máy');
    if (creating && password.length < MIN_PASSWORD_LENGTH) return setError(`Mật khẩu tạm tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`);
    if (creating && password !== confirm) return setError('Nhập lại mật khẩu không khớp');
    setBusy(true);
    setError(null);
    try {
      const base = { fullName: fullName.trim(), email: email.trim() || null, role };
      const saved = creating
        ? await api.createUser({ ...base, username: username.trim(), factoryIds: needsFactories ? factoryIds : [], password })
        : await api.updateUser(user.userId, { ...base, isActive });
      props.onSaved(saved, creating ? `Đã tạo tài khoản ${saved.username}` : `Đã lưu tài khoản ${saved.username}`);
    } catch (err) {
      const text = errorText(err, 'Không lưu được tài khoản');
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={creating ? 'Tạo tài khoản' : `Sửa tài khoản ${user.username}`} onClose={props.onClose} wide>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {creating && (
          <Field label="Tên đăng nhập (3–50 ký tự không dấu)">
            <input className={INPUT} autoFocus autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} />
          </Field>
        )}
        <Field label="Họ tên">
          <input className={INPUT} autoFocus={!creating} value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="Email (không bắt buộc)">
          <input className={INPUT} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Vai trò">
          <select className={INPUT} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">— Chọn vai trò —</option>
            {roleChoices.map((r) => (
              <option key={r.roleCode} value={r.roleCode}>
                {r.roleName} ({r.roleCode}) · {r.factoryScope === 'ALL' ? 'mọi nhà máy' : 'nhà máy được gán'}
              </option>
            ))}
          </select>
        </Field>
        {needsFactories && (
          <div className="flex flex-col gap-1 text-sm">
            Nhà máy được gán
            <FactoryChecklist factories={factories} selected={factoryIds} onChange={setFactoryIds} />
          </div>
        )}
        {!creating && selectedRole?.factoryScope === 'ASSIGNED' && user.factoryIds.length === 0 && (
          <p className="text-sm text-amber-700 dark:text-amber-400">Tài khoản chưa có nhà máy: dùng "Gán nhà máy" trước khi đổi sang vai trò này.</p>
        )}
        {!creating && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Đang hoạt động (bỏ chọn để khóa tài khoản)
          </label>
        )}
        {creating && (
          <>
            <Field label={`Mật khẩu tạm (tối thiểu ${MIN_PASSWORD_LENGTH} ký tự)`}>
              <input className={INPUT} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label="Nhập lại mật khẩu tạm">
              <input className={INPUT} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
          </>
        )}
        <ErrorLine text={error} />
        <Actions onClose={props.onClose} busy={busy} submitLabel={creating ? 'Tạo tài khoản' : 'Lưu'} />
      </form>
    </Dialog>
  );
}

export function FactoriesDialog(props: { user: UserAccount; factories: FactoryOption[]; onClose(): void; onSaved(user: UserAccount, message: string): void }) {
  const [selected, setSelected] = useState<number[]>(props.user.factoryIds);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const assigned = props.user.factoryScope === 'ASSIGNED';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (assigned && selected.length === 0) return setError('Vai trò chỉ thấy nhà máy được gán: phải có ít nhất một nhà máy');
    setBusy(true);
    setError(null);
    try {
      const saved = await api.setUserFactories(props.user.userId, selected);
      props.onSaved(saved, `Đã gán nhà máy cho ${saved.username}`);
    } catch (err) {
      const text = errorText(err, 'Không gán được nhà máy');
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Gán nhà máy · ${props.user.username}`} onClose={props.onClose} wide>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        {!assigned && (
          <p className="text-sm text-slate-500 dark:text-slate-400">Vai trò hiện tại thấy mọi nhà máy; danh sách gán chỉ có tác dụng khi đổi sang vai trò "nhà máy được gán".</p>
        )}
        <FactoryChecklist factories={props.factories} selected={selected} onChange={setSelected} />
        <ErrorLine text={error} />
        <Actions onClose={props.onClose} busy={busy} submitLabel="Lưu" />
      </form>
    </Dialog>
  );
}

export function ResetPasswordDialog(props: { user: UserAccount; onClose(): void; onDone(message: string): void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    // AC-T40.07: sai ở đây thì không gọi API.
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`);
    if (password !== confirm) return setError('Nhập lại mật khẩu không khớp');
    setBusy(true);
    setError(null);
    try {
      await api.resetUserPassword(props.user.userId, password);
      props.onDone(`Đã đặt lại mật khẩu cho ${props.user.username}; các phiên đang mở của tài khoản này đã bị đăng xuất`);
    } catch (err) {
      const text = errorText(err, 'Không đặt lại được mật khẩu');
      if (text) setError(text);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Đặt lại mật khẩu · ${props.user.username}`} onClose={props.onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Field label={`Mật khẩu mới (tối thiểu ${MIN_PASSWORD_LENGTH} ký tự)`}>
          <input className={INPUT} type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Nhập lại mật khẩu mới">
          <input className={INPUT} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <ErrorLine text={error} />
        <Actions onClose={props.onClose} busy={busy} submitLabel="Đặt lại" />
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
  const [error, setError] = useState<string | null>(null);
  const [usage, setUsage] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.deleteUser(props.user.userId);
      props.onDeleted(`Đã xóa tài khoản ${props.user.username}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError(err.message);
        setUsage(err.details.map((d) => d.message));
      } else {
        const text = errorText(err, 'Không xóa được tài khoản');
        if (text) setError(text);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Xóa tài khoản · ${props.user.username}`} onClose={props.onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {usage === null ? (
          <p className="text-sm">Chỉ xóa được tài khoản chưa có dữ liệu (chưa đăng nhập, chưa nạp file, khóa tồn, …). Thao tác này không hoàn tác được.</p>
        ) : (
          <div className="flex flex-col gap-2 text-sm">
            <p role="alert" className="text-red-700 dark:text-red-400">
              {error}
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
            Đóng
          </button>
          {usage !== null ? (
            props.canLock && props.user.isActive && (
              <button type="button" onClick={props.onLock} className={BUTTON_PRIMARY}>
                Khóa tài khoản
              </button>
            )
          ) : (
            <button type="submit" disabled={busy} className={BUTTON_DANGER}>
              {busy ? 'Đang xóa…' : 'Xóa'}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
