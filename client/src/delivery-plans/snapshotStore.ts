// Trạng thái "Đã gửi" và ghi chú của "Chụp lịch" (US-DEL-02, AC-DEL-02.8 → .10). Chép từ snapshotStore.ts của bản FE (TASK-050), giữ nguyên
// thuật toán; tên khóa đổi theo quy ước bản 3 (`premixtrack_…`, kiểm ở clientTokenStorage.test.ts) và bỏ mục sai dạng khi đọc. Chủ dự án duyệt 29/11/2026 (như FE): lưu trong localStorage của trình duyệt này, không chia sẻ giữa người dùng, không lưu ảnh, ứng dụng
// không gửi email. Khóa theo tuần + nhà máy + NCC + loại hàng. localStorage có thể bị chặn hoặc lỗi → mọi đọc ghi bọc try/catch; lỗi thì coi như chưa gửi
// và `markSent` trả false để giao diện báo `storageBlocked` (ảnh vẫn chụp được).
export interface SnapshotScope {
  weekStart: string;
  factory: string;
  supplier: string;
  category: string;
}

export interface SentEntry {
  sent: boolean;
  /** Thời điểm chụp (ISO). */
  at: string;
  rows: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const STORE_KEY = 'premixtrack_delivery_snapshots';

export const scopeKey = (s: SnapshotScope) => [s.weekStart, s.factory, s.supplier, s.category].join('|');

export function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readAll(storage: StorageLike | null): Record<string, SentEntry> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(STORE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    // Khác FE: bỏ mục sai dạng (ai đó sửa tay storage) để nhật ký không lỗi khi sắp xếp theo `at`
    return Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([, e]) => isEntry(e))) as Record<string, SentEntry>;
  } catch {
    return {};
  }
}

function isEntry(e: unknown): e is SentEntry {
  if (!e || typeof e !== 'object') return false;
  const o = e as Record<string, unknown>;
  return typeof o.sent === 'boolean' && typeof o.at === 'string' && !Number.isNaN(Date.parse(o.at)) && typeof o.rows === 'number';
}

function writeAll(storage: StorageLike | null, all: Record<string, SentEntry>): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

export const isSent = (storage: StorageLike | null, scope: SnapshotScope) => readAll(storage)[scopeKey(scope)]?.sent === true;

/** Số phạm vi đã gửi của một tuần (hiện trên nút Chụp lịch). */
export const sentCountOfWeek = (storage: StorageLike | null, weekStart: string) =>
  Object.entries(readAll(storage)).filter(([k, e]) => e.sent && k.startsWith(`${weekStart}|`)).length;

/** Đánh dấu đã gửi; `now` do nơi gọi truyền vào (không đọc đồng hồ ở đây). */
export function markSent(storage: StorageLike | null, scope: SnapshotScope, rows: number, now: Date): boolean {
  const all = readAll(storage);
  all[scopeKey(scope)] = { sent: true, at: now.toISOString(), rows };
  return writeAll(storage, all);
}

/** Bỏ tick "Đã gửi": giữ dòng nhật ký nhưng mở khóa nút Chụp. */
export function unmarkSent(storage: StorageLike | null, scope: SnapshotScope): boolean {
  const all = readAll(storage);
  const e = all[scopeKey(scope)];
  if (!e) return true;
  all[scopeKey(scope)] = { ...e, sent: false };
  return writeAll(storage, all);
}

// Ghi chú tay của Chụp lịch: lưu riêng với trạng thái "Đã gửi", chỉ trên trình duyệt này (không chia sẻ giữa người dùng).
const NOTE_KEY = 'premixtrack_delivery_snapshot_notes';

function readNotes(storage: StorageLike | null): Record<string, string> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(NOTE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export const noteOf = (storage: StorageLike | null, scope: SnapshotScope) => {
  const v = readNotes(storage)[scopeKey(scope)];
  return typeof v === 'string' ? v : '';
};

/** Lưu ghi chú; lỗi (localStorage bị chặn) thì bỏ qua, ghi chú vẫn dùng được trong phiên hiện tại. */
export function setNote(storage: StorageLike | null, scope: SnapshotScope, text: string): void {
  if (!storage) return;
  const all = readNotes(storage);
  all[scopeKey(scope)] = text;
  try {
    storage.setItem(NOTE_KEY, JSON.stringify(all));
  } catch {
    /* bỏ qua: trình duyệt chặn lưu */
  }
}

/** Nhật ký của một tuần, mới nhất trước. */
export function logOfWeek(storage: StorageLike | null, weekStart: string): Array<{ scope: SnapshotScope } & SentEntry> {
  return Object.entries(readAll(storage))
    .filter(([k]) => k.startsWith(`${weekStart}|`))
    .map(([k, e]) => {
      const [w, factory = '', supplier = '', category = ''] = k.split('|');
      return { scope: { weekStart: w, factory, supplier, category }, ...e };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
