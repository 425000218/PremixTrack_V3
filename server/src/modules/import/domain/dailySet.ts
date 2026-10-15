// Quy tắc bộ 5 file của một ngày chốt (Q-018, BR-17; TASK-013). Hàm thuần.

export type DailySetType = 'ONHAND' | 'MOVEMENT' | 'PO_PENDING' | 'POR' | 'TRANSFER';

/** Thứ tự ghi trong transaction của bộ (cũng là thứ tự hiển thị). */
export const DAILY_SET_TYPES: readonly DailySetType[] = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER'];

const LABEL: Record<DailySetType, string> = {
  ONHAND: 'On Hand',
  MOVEMENT: 'Inventory Movement Report',
  PO_PENDING: 'PO Pending',
  POR: 'PO receipt',
  TRANSFER: 'TransferOrderInquiry (TO)',
};

/** Nhận loại file theo tên file ERP; không khớp → null. */
export function dailySetTypeFromFileName(fileName: string): DailySetType | null {
  const name = fileName.trim();
  if (/^on\s*hand\b/i.test(name)) return 'ONHAND';
  if (/inventory\s+movement\s+report/i.test(name)) return 'MOVEMENT';
  if (/^po\s+pending\b/i.test(name)) return 'PO_PENDING';
  if (/^po\s+receipt\b/i.test(name)) return 'POR';
  if (/^transfer\s*order\s*inquiry/i.test(name)) return 'TRANSFER';
  return null;
}

export interface DailySetCheck<T extends { fileName: string }> {
  /** Loại → file, chỉ khi mỗi loại có đúng một file. */
  byType: Partial<Record<DailySetType, T>>;
  errors: string[];
}

/** Đủ 5 loại, mỗi loại một file, không có file lạ (AC-T13.01). */
export function checkDailySetFiles<T extends { fileName: string }>(files: T[]): DailySetCheck<T> {
  const errors: string[] = [];
  const grouped = new Map<DailySetType, T[]>();
  for (const f of files) {
    const type = dailySetTypeFromFileName(f.fileName);
    if (type === null) {
      errors.push(`File "${f.fileName}" không thuộc loại nào của bộ 5 file (tên file không đúng mẫu ERP)`);
      continue;
    }
    grouped.set(type, [...(grouped.get(type) ?? []), f]);
  }
  const byType: Partial<Record<DailySetType, T>> = {};
  for (const type of DAILY_SET_TYPES) {
    const list = grouped.get(type) ?? [];
    if (list.length === 0) errors.push(`Thiếu file ${LABEL[type]}`);
    else if (list.length > 1) errors.push(`Có ${list.length} file ${LABEL[type]}: ${list.map((f) => f.fileName).join(', ')}`);
    else byType[type] = list[0];
  }
  return { byType, errors };
}

/**
 * Ngày chốt C của bộ và lỗi lệch ngày (AC-T13.03). `dates`: ngày chốt mà từng loại có ngày suy ra được
 * (ONHAND, MOVEMENT, PO_PENDING: C = D − 1; POR: ngày cuối của khoảng); loại chưa đọc được ngày thì bỏ qua
 * (lỗi tên file đã báo riêng). C lấy theo On Hand, không có thì theo loại đầu tiên có ngày.
 */
export function checkSameSnapshot(dates: Partial<Record<DailySetType, string>>): { snapshotDate: string | null; errors: string[] } {
  const known = DAILY_SET_TYPES.filter((t) => dates[t] !== undefined);
  if (known.length === 0) return { snapshotDate: null, errors: [] };
  const snapshotDate = dates[known[0]]!;
  const distinct = new Set(known.map((t) => dates[t]));
  if (distinct.size === 1) return { snapshotDate, errors: [] };
  const detail = known.map((t) => `${LABEL[t]}: ${dates[t]}`).join('; ');
  return { snapshotDate, errors: [`Các file không cùng ngày chốt (${detail})`] };
}
