// Gắn lựa chọn cột với React: đọc từ localStorage khi mở bảng (và khi đổi người dùng), ghi mỗi khi người dùng đổi.
// Logic nằm ở columnPrefs.ts (hàm thuần, có test); file này chỉ nối state.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import {
  applyPrefs,
  browserStore,
  clearPrefs,
  defaultPrefs,
  readPrefs,
  sanitizePrefs,
  storageKey,
  writePrefs,
  type ColumnPrefs,
  type ColumnSpec,
} from './columnPrefs';

export interface ColumnPrefsState<C extends ColumnSpec> {
  /** Cột sẽ vẽ, đã áp thứ tự và ẩn. */
  visible: C[];
  prefs: ColumnPrefs;
  /** Người dùng đổi: lưu ngay. */
  update(next: ColumnPrefs): void;
  /** Đặt lại mặc định: xóa mục đã lưu. */
  reset(): void;
}

/** `tableId` rỗng/undefined = bảng không bật chọn cột: trả đủ cột đúng thứ tự khai báo, không đụng localStorage. */
export function useColumnPrefs<C extends ColumnSpec>(tableId: string | undefined, columns: readonly C[]): ColumnPrefsState<C> {
  const { user } = useAuth();
  const key = tableId ? storageKey(user?.userId ?? null, tableId) : null;
  // Chữ ký danh sách cột: cột thêm/bớt (ví dụ quyền tạo đề nghị) thì làm sạch lại lựa chọn.
  const signature = columns.map((c) => `${c.key}:${c.pin ?? ''}:${c.locked ? 1 : 0}`).join('|');
  const [prefs, setPrefs] = useState<ColumnPrefs>(() => (key ? readPrefs(browserStore(), key, columns) : defaultPrefs(columns)));

  // Đổi người dùng hoặc bảng → đọc lại theo khóa mới.
  useEffect(() => {
    setPrefs(key ? readPrefs(browserStore(), key, columns) : defaultPrefs(columns));
  }, [key, signature]);

  const update = useCallback(
    (next: ColumnPrefs) => {
      const clean = sanitizePrefs(next, columns);
      setPrefs(clean);
      if (key) writePrefs(browserStore(), key, clean);
    },
    [key, signature],
  );
  const reset = useCallback(() => {
    setPrefs(defaultPrefs(columns));
    if (key) clearPrefs(browserStore(), key);
  }, [key, signature]);

  const visible = useMemo(() => (tableId ? applyPrefs(columns, prefs) : [...columns]), [tableId, columns, prefs]);
  return { visible, prefs, update, reset };
}
