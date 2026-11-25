// Chọn cột hiện/ẩn và thứ tự cột của bảng (AC-POS-01.6; chủ dự án yêu cầu 06/11/2026, Q-064). Hàm THUẦN nhận "kho lưu" làm tham số,
// không chạm DOM hay React, để test được ở server/tests/unit/columnPrefs.test.ts. Cùng i18n/ và theme/ đây là nơi duy nhất dùng
// localStorage (test clientTokenStorage.test.ts kiểm): chỉ một họ khóa `premixtrack_cols:<người dùng>:<bảng>`, giá trị là danh sách mã
// cột (không phải token, tên đăng nhập hay dữ liệu nghiệp vụ). Không lưu lên server.

/** Họ khóa duy nhất của file này trong localStorage; khóa đầy đủ do `storageKey` ghép. */
export const COLUMNS_KEY_PREFIX = 'premixtrack_cols';
/** Đổi cấu trúc giá trị lưu thì tăng số này; bản lạ bị bỏ, dùng mặc định. */
const VERSION = 2; // 2: thêm `compact` (bộ Gọn tự chỉnh, AC-POS-01.46); bản 1 bị bỏ, đặt lại mặc định một lần

/** Phần của Storage mà ta cần; localStorage thỏa mãn, test truyền bản giả. */
export interface PrefsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Phần mô tả cột mà logic cần (Column<T> của DataTable thỏa mãn). */
export interface ColumnSpec {
  key: string;
  /** Cố định ở đầu bảng, dính khi cuộn ngang (số px bề rộng). Không ẩn, không đổi chỗ. */
  pin?: number;
  /** Không cho ẩn (nhưng vẫn đổi chỗ được): cột then chốt như Mức. */
  locked?: boolean;
  /** Cột phụ: bộ cột "Gọn" ẩn nó đi. */
  minor?: boolean;
  /**
   * Cột có trong bộ chọn nhưng TẮT mặc định (cột tham khảo thêm sau). Với lựa chọn đã lưu từ trước, cột này chỉ được
   * bật khi người dùng tự bật: cột mới không tự hiện làm vỡ bố cục đã chỉnh.
   */
  defaultHidden?: boolean;
  /**
   * Cột ĐỘNG: khóa đổi theo dữ liệu (vd. mỗi lần nạp Forecast một cột `date:YYYY-MM-DD` của R4). Không lưu, không có trong bộ chọn cột, không ẩn,
   * không kéo đổi chỗ riêng; luôn hiện thành MỘT KHỐI liền theo thứ tự khai báo, đặt ngay trước cột tĩnh đứng sau khối trong khai báo.
   * Khóa đã lưu từ trước (đúng cột động) tự bị bỏ khi đọc, nên lựa chọn cũ không đè thứ tự mới.
   */
  dynamic?: boolean;
}

/** Lựa chọn của người dùng: thứ tự các cột KHÔNG cố định, và các cột đang ẩn. */
export interface ColumnPrefs {
  order: string[];
  hidden: string[];
  /**
   * Bộ "Gọn" tự chỉnh: mã các cột ẩn được mà bộ Gọn giữ hiện. Vắng (undefined) = bộ Gọn mặc định, suy ra từ `minor`/`defaultHidden`.
   * Cột cố định và cột khóa luôn hiện nên không nằm ở đây.
   */
  compact?: string[];
}

export type ColumnPreset = 'full' | 'compact';

const isPinned = (c: ColumnSpec) => c.pin !== undefined;
const isDynamic = (c: ColumnSpec) => c.dynamic === true;
const canHide = (c: ColumnSpec) => !isPinned(c) && !c.locked && !isDynamic(c);

/** Khóa localStorage theo người dùng và bảng. userId là số nội bộ (không phải tên đăng nhập). */
export function storageKey(userId: number | null, tableId: string): string {
  return `${COLUMNS_KEY_PREFIX}:u${userId ?? 0}:${tableId}`;
}

/** Mặc định: đúng thứ tự khai báo, ẩn các cột `defaultHidden`. */
export function defaultPrefs(specs: readonly ColumnSpec[]): ColumnPrefs {
  return { order: specs.filter((c) => !isPinned(c) && !isDynamic(c)).map((c) => c.key), hidden: specs.filter((c) => c.defaultHidden && canHide(c)).map((c) => c.key) };
}

/**
 * Làm sạch một lựa chọn (đọc từ kho hoặc do người dùng sửa) theo danh sách cột HIỆN CÓ:
 * mã lạ/đã xóa bị bỏ; cột mới chưa có trong lựa chọn thêm vào cuối và hiện (trừ cột `defaultHidden`: thêm vào cuối nhưng ẩn);
 * cột cố định luôn ở đầu và hiện; cột khóa không ẩn được; luôn còn ít nhất một cột hiện.
 * "Cột mới" = vắng trong `order` đã lưu: sanitize luôn ghi đủ mọi cột vào `order`, nên cột người dùng đã bật vẫn nằm trong `order`.
 */
export function sanitizePrefs(raw: unknown, specs: readonly ColumnSpec[]): ColumnPrefs {
  const movable = specs.filter((c) => !isPinned(c) && !isDynamic(c));
  const known = new Set(movable.map((c) => c.key));
  const hideable = new Set(specs.filter(canHide).map((c) => c.key));
  const r = (raw && typeof raw === 'object' ? raw : {}) as { order?: unknown; hidden?: unknown; compact?: unknown };
  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

  const order: string[] = [];
  for (const k of strings(r.order)) if (known.has(k) && !order.includes(k)) order.push(k);
  const added: string[] = [];
  for (const c of movable) {
    if (order.includes(c.key)) continue;
    order.push(c.key);
    added.push(c.key);
  }

  const hidden: string[] = [];
  for (const k of strings(r.hidden)) if (hideable.has(k) && !hidden.includes(k)) hidden.push(k);
  // Lựa chọn rỗng/hỏng (chưa lưu gì) cũng đi đường này: mọi cột đều "mới", nên ra đúng mặc định.
  for (const c of specs) if (added.includes(c.key) && c.defaultHidden && canHide(c) && !hidden.includes(c.key)) hidden.push(c.key);

  // Bộ Gọn tự chỉnh: chỉ giữ mã ẩn được; trùng bộ mặc định thì bỏ (để "Đặt lại" và so sánh không phân biệt hai cách ghi).
  let compact: string[] | undefined;
  if (Array.isArray(r.compact)) {
    const kept: string[] = [];
    for (const k of strings(r.compact)) if (hideable.has(k) && !kept.includes(k)) kept.push(k);
    const def = defaultCompact(specs);
    compact = kept.length === def.length && kept.every((k) => def.includes(k)) ? undefined : kept;
  }
  const withCompact = (p: { order: string[]; hidden: string[] }): ColumnPrefs => (compact === undefined ? p : { ...p, compact });

  // Phải còn ít nhất một cột hiện: cột cố định và cột khóa không ẩn được nên chỉ xảy ra khi bảng toàn cột thường.
  if (specs.length > 0 && specs.every((c) => hidden.includes(c.key))) return withCompact({ order, hidden: [] });
  return withCompact({ order, hidden });
}

/** Bộ Gọn MẶC ĐỊNH: mã các cột ẩn được mà bộ Gọn giữ hiện = mọi cột không `minor`, không `defaultHidden`. */
export function defaultCompact(specs: readonly ColumnSpec[]): string[] {
  return specs.filter((c) => canHide(c) && !c.minor && !c.defaultHidden).map((c) => c.key);
}

/** Bộ Gọn đang áp dụng: bản tự chỉnh nếu có, không thì mặc định. */
export function compactKeysOf(prefs: ColumnPrefs, specs: readonly ColumnSpec[]): string[] {
  return sanitizePrefs(prefs, specs).compact ?? defaultCompact(specs);
}

/** Có đang dùng bộ Gọn tự chỉnh không (để bật nút "Gọn mặc định"). */
export function hasCustomCompact(prefs: ColumnPrefs, specs: readonly ColumnSpec[]): boolean {
  return sanitizePrefs(prefs, specs).compact !== undefined;
}

/** Cột này có nằm trong bộ Gọn không (cột cố định, cột khóa: luôn có). */
export function inCompact(prefs: ColumnPrefs, specs: readonly ColumnSpec[], key: string): boolean {
  const spec = specs.find((c) => c.key === key);
  if (!spec) return false;
  return !canHide(spec) || compactKeysOf(prefs, specs).includes(key);
}

/** Đặt cột `key` vào / ra bộ Gọn (ô "Gọn" cạnh mỗi cột). Cột cố định, cột khóa, mã lạ: không đổi. */
export function setInCompact(prefs: ColumnPrefs, specs: readonly ColumnSpec[], key: string, on: boolean): ColumnPrefs {
  const spec = specs.find((c) => c.key === key);
  const p = sanitizePrefs(prefs, specs);
  if (!spec || !canHide(spec)) return p;
  const cur = compactKeysOf(p, specs);
  const next = on ? (cur.includes(key) ? cur : [...cur, key]) : cur.filter((k) => k !== key);
  return sanitizePrefs({ ...p, compact: next }, specs);
}

/** Nút "Lưu cột đang hiện làm Gọn": bộ Gọn = các cột ẩn được đang hiện. */
export function saveVisibleAsCompact(prefs: ColumnPrefs, specs: readonly ColumnSpec[]): ColumnPrefs {
  const p = sanitizePrefs(prefs, specs);
  return sanitizePrefs({ ...p, compact: specs.filter((c) => canHide(c) && !p.hidden.includes(c.key)).map((c) => c.key) }, specs);
}

/** Nút "Gọn mặc định": bỏ bộ Gọn tự chỉnh, giữ thứ tự và cột đang hiện. */
export function resetCompact(prefs: ColumnPrefs, specs: readonly ColumnSpec[]): ColumnPrefs {
  const p = sanitizePrefs(prefs, specs);
  return { order: p.order, hidden: p.hidden };
}

/** Danh sách cột sẽ vẽ: cột cố định (đúng thứ tự khai báo) rồi các cột còn lại theo lựa chọn, bỏ cột ẩn. */
export function applyPrefs<C extends ColumnSpec>(columns: readonly C[], prefs: ColumnPrefs): C[] {
  const p = sanitizePrefs(prefs, columns);
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const pinned = columns.filter(isPinned);
  const rest = p.order.map((k) => byKey.get(k)).filter((c): c is C => c !== undefined && !p.hidden.includes(c.key));
  const dynamic = columns.filter(isDynamic);
  if (dynamic.length === 0) return [...pinned, ...rest];
  // Khối cột động: ngay trước cột tĩnh (không cố định) đầu tiên khai báo SAU khối; cột đó đang ẩn hoặc không có thì cuối bảng.
  const firstDynamic = columns.indexOf(dynamic[0]);
  const anchor = columns.slice(firstDynamic).find((c) => !isPinned(c) && !isDynamic(c));
  const at = anchor ? rest.findIndex((c) => c.key === anchor.key) : -1;
  return [...pinned, ...(at < 0 ? [...rest, ...dynamic] : [...rest.slice(0, at), ...dynamic, ...rest.slice(at)])];
}

/** Các cột đang hiện / tổng số cột (cho nhãn nút "Cột 9/13"). */
export function visibleCount(columns: readonly ColumnSpec[], prefs: ColumnPrefs): number {
  return applyPrefs(columns, prefs).length;
}

/** Bật/tắt một cột. Cột cố định, cột khóa: không đổi. Tắt cột cuối cùng đang hiện: không đổi. */
export function setVisible(prefs: ColumnPrefs, specs: readonly ColumnSpec[], key: string, visible: boolean): ColumnPrefs {
  const spec = specs.find((c) => c.key === key);
  const p = sanitizePrefs(prefs, specs);
  if (!spec || !canHide(spec)) return p;
  if (visible) return { ...p, hidden: p.hidden.filter((k) => k !== key) };
  if (p.hidden.includes(key)) return p;
  const next = { ...p, hidden: [...p.hidden, key] };
  return specs.every((c) => next.hidden.includes(c.key)) ? p : next; // sanitize sẽ hoàn tác "ẩn hết", nên kiểm trước
}

/** Đổi chỗ một cột lên (delta = -1) hoặc xuống (+1) trong thứ tự. Ra ngoài biên: không đổi. */
export function moveColumn(prefs: ColumnPrefs, specs: readonly ColumnSpec[], key: string, delta: -1 | 1): ColumnPrefs {
  const p = sanitizePrefs(prefs, specs);
  const i = p.order.indexOf(key);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= p.order.length) return p;
  const order = [...p.order];
  [order[i], order[j]] = [order[j], order[i]];
  return { ...p, order };
}

/** Kéo-thả: đưa cột `from` tới đúng vị trí hiện tại của cột `to` (các cột giữa dồn lại). */
export function dropColumn(prefs: ColumnPrefs, specs: readonly ColumnSpec[], from: string, to: string): ColumnPrefs {
  const p = sanitizePrefs(prefs, specs);
  const i = p.order.indexOf(from);
  const j = p.order.indexOf(to);
  if (i < 0 || j < 0 || i === j) return p;
  const order = [...p.order];
  order.splice(i, 1);
  order.splice(j, 0, from);
  return { ...p, order };
}

/** Bộ cột gợi sẵn. "Đầy đủ" bật mọi cột (kể cả `defaultHidden`); "Gọn" ẩn cột phụ (`minor`) và cột `defaultHidden`, giữ thứ tự hiện tại. */
export function presetPrefs(prefs: ColumnPrefs, specs: readonly ColumnSpec[], preset: ColumnPreset): ColumnPrefs {
  const p = sanitizePrefs(prefs, specs);
  if (preset === 'full') return { ...p, hidden: [] };
  const keep = compactKeysOf(p, specs);
  return sanitizePrefs({ ...p, hidden: specs.filter((c) => canHide(c) && !keep.includes(c.key)).map((c) => c.key) }, specs);
}

/** Lựa chọn có khác mặc định không (để bật nút "Đặt lại"). */
export function isCustomized(prefs: ColumnPrefs, specs: readonly ColumnSpec[]): boolean {
  const p = sanitizePrefs(prefs, specs);
  const d = defaultPrefs(specs);
  const sameHidden = p.hidden.length === d.hidden.length && p.hidden.every((k) => d.hidden.includes(k));
  return !sameHidden || p.compact !== undefined || p.order.some((k, i) => k !== d.order[i]);
}

/** Bộ cột đang áp dụng khớp bộ nào (để tô nút), hoặc null khi tự chỉnh. */
export function activePreset(prefs: ColumnPrefs, specs: readonly ColumnSpec[]): ColumnPreset | null {
  const p = sanitizePrefs(prefs, specs);
  const compact = presetPrefs(p, specs, 'compact').hidden;
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((k) => b.includes(k));
  if (p.hidden.length === 0) return 'full';
  return same(p.hidden, compact) ? 'compact' : null;
}

/** Đọc: không có kho, không có khóa, JSON hỏng, bản lạ hoặc kho ném lỗi → mặc định (đủ cột). */
export function readPrefs(store: PrefsStore | null, key: string, specs: readonly ColumnSpec[]): ColumnPrefs {
  if (!store) return defaultPrefs(specs);
  try {
    const text = store.getItem(key);
    if (!text) return defaultPrefs(specs);
    const parsed = JSON.parse(text) as { v?: unknown; order?: unknown; hidden?: unknown; compact?: unknown } | null;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== VERSION) return defaultPrefs(specs);
    return sanitizePrefs(parsed, specs);
  } catch {
    return defaultPrefs(specs);
  }
}

/** Ghi (chỉ khi người dùng đổi); lỗi ghi bị nuốt và trả false: lựa chọn vẫn có tác dụng trong phiên. */
export function writePrefs(store: PrefsStore | null, key: string, prefs: ColumnPrefs): boolean {
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify({ v: VERSION, order: prefs.order, hidden: prefs.hidden, ...(prefs.compact ? { compact: prefs.compact } : {}) }));
    return true;
  } catch {
    return false;
  }
}

/** Xóa lựa chọn đã lưu (nút "Đặt lại mặc định"). */
export function clearPrefs(store: PrefsStore | null, key: string): boolean {
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Kho của trình duyệt; bị chặn (cửa sổ riêng tư, chính sách) → null và bảng chạy với mặc định. */
export function browserStore(): PrefsStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
