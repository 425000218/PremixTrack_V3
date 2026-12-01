// Hàm THUẦN tách cột Chi tiết của nhật ký thành các dòng "trường: trước → sau" (AC-ADM-03.5 → .7, UI-7). Không React, không DOM,
// để test ở server/tests/unit. Chỉ xếp lại dữ liệu server trả về, không tính thêm số nào (G3).
// Khóa JSON theo BR-53: {"old":{…}|null,"new":{…}|null}, {"added":[…],"removed":[…]}, {"changedCells","oldTotalKg","newTotalKg"}.

/** Số dòng hiện sẵn; phần còn lại gập sau nút "Xem thêm (n)". */
export const VISIBLE_ROWS = 3;

export interface ChangeRow {
  /** Tên trường đúng như server ghi; dòng tổng kg của kế hoạch giao dùng `TOTAL_KG_KEY`. */
  key: string;
  /** Có thuộc tính này = có giá trị trước để hiện. */
  before?: unknown;
  /** Có thuộc tính này = có giá trị sau để hiện. */
  after?: unknown;
  /** Trước và sau giống nhau: chỉ hiện một lần, chữ thường. */
  same?: true;
}

export type ParsedDetail = { kind: 'rows'; rows: ChangeRow[] } | { kind: 'text'; text: string };

export const TOTAL_KG_KEY = 'totalKg';

/** Khóa nhạy cảm: mật khẩu, hash, token, bí mật. Server đã che giá trị (auditView.maskSecrets); đây là lớp ẩn thứ hai ở giao diện.
    `m.t ?kh.u`: tên khóa tiếng Việt, dùng dấu chấm để không viết chữ có dấu ngoài client/src/i18n (AC-ALL-04.6). */
const SECRET_KEY = /pass(word|wd)?|pwd|m.t ?kh.u|hash|token|secret|jwt|salt|cookie|authorization|api[-_]?key/i;
/** `"khóaNhạyCảm": "giá trị"` trong chữ không đọc được thành JSON (ví dụ chuỗi bị cắt ở 1000 ký tự). */
const SECRET_PAIR = /("[^"\\]*(?:password|passwd|pwd|hash|token|secret|jwt|salt|cookie|authorization|api[-_]?key)[^"\\]*"\s*:\s*)"(?:[^"\\]|\\.)*(?:"|$)/gi;

export function isSecretKey(key: string): boolean {
  return SECRET_KEY.test(key);
}

type Obj = Record<string, unknown>;

const isObject = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Bỏ mọi khóa nhạy cảm, kể cả khóa lồng trong đối tượng hoặc mảng. */
export function stripSecrets(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => !isSecretKey(k))
      .map(([k, v]) => [k, stripSecrets(v)]),
  );
}

/** Dòng của cặp `old` / `new`: tạo mới chỉ có sau, xóa chỉ có trước; trường đổi đứng trước trường giữ nguyên (3 dòng đầu thấy ngay chỗ đổi). */
function oldNewRows(oldValue: Obj, newValue: Obj): ChangeRow[] {
  const keys = [...new Set([...Object.keys(oldValue), ...Object.keys(newValue)])];
  const rows = keys.map((key): ChangeRow => {
    const inOld = Object.hasOwn(oldValue, key);
    const inNew = Object.hasOwn(newValue, key);
    if (inOld && inNew) {
      return JSON.stringify(oldValue[key]) === JSON.stringify(newValue[key])
        ? { key, after: newValue[key], same: true }
        : { key, before: oldValue[key], after: newValue[key] };
    }
    return inOld ? { key, before: oldValue[key] } : { key, after: newValue[key] };
  });
  return [...rows.filter((r) => !r.same), ...rows.filter((r) => r.same)];
}

/** `old`/`new` hợp lệ khi là đối tượng, `null` hoặc vắng mặt. */
const isSide = (v: unknown): boolean => v === undefined || v === null || isObject(v);

export function parseAuditDetail(detail: string): ParsedDetail {
  const verbatim: ParsedDetail = { kind: 'text', text: detail.replace(SECRET_PAIR, '$1"***"') };
  let value: unknown;
  try {
    value = JSON.parse(detail);
  } catch {
    return verbatim;
  }
  if (!isObject(value)) {
    // JSON nhưng không phải đối tượng: hiện nguyên văn; nếu phải bỏ khóa nhạy cảm thì viết lại từ dữ liệu đã lọc.
    const safe = stripSecrets(value);
    return JSON.stringify(safe) === JSON.stringify(value) ? verbatim : { kind: 'text', text: JSON.stringify(safe) };
  }
  const data = stripSecrets(value) as Obj;
  if (!isSide(data.old) || !isSide(data.new)) return { kind: 'text', text: JSON.stringify(data) };

  const rows: ChangeRow[] = oldNewRows(isObject(data.old) ? data.old : {}, isObject(data.new) ? data.new : {});
  const hasTotals = Object.hasOwn(data, 'oldTotalKg') && Object.hasOwn(data, 'newTotalKg');
  for (const [key, v] of Object.entries(data)) {
    if (key === 'old' || key === 'new' || (hasTotals && (key === 'oldTotalKg' || key === 'newTotalKg'))) continue;
    // "removed" là thứ bị bớt đi nên đứng ở phía trước; mọi khóa khác ngoài old/new là giá trị sau.
    rows.push(key === 'removed' ? { key, before: v } : { key, after: v });
  }
  if (hasTotals) rows.push({ key: TOTAL_KG_KEY, before: data.oldTotalKg, after: data.newTotalKg });
  return { kind: 'rows', rows };
}
