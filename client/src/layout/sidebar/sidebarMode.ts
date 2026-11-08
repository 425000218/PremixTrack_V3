// Chế độ thanh bên trái (AC-LAY-01.x; chủ dự án yêu cầu 08/11/2026): mở đầy đủ → dải biểu tượng → ẩn hẳn. Hàm THUẦN nhận "kho lưu" làm tham số,
// không chạm DOM hay React, để test được ở server/tests/unit/sidebarMode.test.ts. Cùng i18n/, theme/ và ui/columns/ đây là nơi dùng localStorage
// (test clientTokenStorage.test.ts kiểm): chỉ một họ khóa `premixtrack_sidebar:u<mã người dùng>`, giá trị là full | rail | hidden
// (không phải token, tên đăng nhập hay dữ liệu nghiệp vụ). Không lưu lên server.

/** Họ khóa duy nhất của file này trong localStorage; khóa đầy đủ do `sidebarKey` ghép. */
export const SIDEBAR_KEY_PREFIX = 'premixtrack_sidebar';

export type SidebarMode = 'full' | 'rail' | 'hidden';
/** Thứ tự vòng của nút ở thanh trên: đầy đủ → dải biểu tượng → ẩn → đầy đủ. */
export const SIDEBAR_MODES: readonly SidebarMode[] = ['full', 'rail', 'hidden'];

/** Phần của Storage mà ta cần; localStorage thỏa mãn, test truyền bản giả. */
export interface SidebarStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isSidebarMode(value: unknown): value is SidebarMode {
  return value === 'full' || value === 'rail' || value === 'hidden';
}

/** Khóa localStorage theo người dùng. userId là số nội bộ (không phải tên đăng nhập). */
export function sidebarKey(userId: number | null): string {
  return `${SIDEBAR_KEY_PREFIX}:u${userId ?? 0}`;
}

/** Trạng thái kế tiếp của nút: full → rail → hidden → full. */
export function nextSidebarMode(mode: SidebarMode): SidebarMode {
  return SIDEBAR_MODES[(SIDEBAR_MODES.indexOf(mode) + 1) % SIDEBAR_MODES.length];
}

/** Mặc định khi chưa có lựa chọn: ≥1024px mở đầy đủ, 768–1023px dải biểu tượng (AC-ALL-07.3). */
export function defaultSidebarMode(wide: boolean): SidebarMode {
  return wide ? 'full' : 'rail';
}

/** Đọc lựa chọn đã lưu; không có kho, không có khóa, giá trị lạ hoặc kho ném lỗi → null (dùng mặc định theo độ rộng). */
export function readSidebarMode(store: SidebarStore | null, userId: number | null): SidebarMode | null {
  if (!store) return null;
  const key = sidebarKey(userId);
  try {
    const saved = store.getItem(key);
    return isSidebarMode(saved) ? saved : null;
  } catch {
    return null;
  }
}

/** Ghi lựa chọn; lỗi ghi (chế độ riêng tư, bị chặn) bị nuốt và trả false: lựa chọn vẫn có tác dụng trong phiên. */
export function writeSidebarMode(store: SidebarStore | null, userId: number | null, mode: SidebarMode): boolean {
  if (!store) return false;
  const key = sidebarKey(userId);
  try {
    store.setItem(key, mode);
    return true;
  } catch {
    return false;
  }
}

/** localStorage của trình duyệt, hoặc null khi không có/bị chặn (chỉ truy cập thuộc tính cũng có thể ném lỗi). */
export function sidebarStore(): SidebarStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
