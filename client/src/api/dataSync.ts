// Đầu mối làm mới dữ liệu giữ trong trang (AC-ALL-09.x): kho danh mục và các giá trị tự làm mới đăng ký ở đây.
//   - `notifyDataWritten`: mọi request ghi thành công (api/client.ts) → bỏ cả kho danh mục, tải lại số đếm và độ mới dữ liệu.
//   - `setCacheOwner`: đăng xuất, phiên hết hiệu lực, đổi người dùng, đổi quyền hoặc nhà máy được gán → bỏ sạch (G5).
// File THUẦN: chỉ import queryCache.ts.
import { createQueryCache } from './queryCache';

/** Danh mục ít đổi (nhà máy, Category, NCC, nguyên liệu cho ô lọc, ngày chốt). KHÔNG dùng cho bảng nghiệp vụ. */
export const catalogCache = createQueryCache();

interface Syncable {
  refresh(): void;
  reset(): void;
}

const live: Syncable[] = [];
let owner: string | null = null;

export function registerLive(resource: Syncable): void {
  live.push(resource);
}

export function notifyDataWritten(): void {
  catalogCache.clear();
  for (const r of live) r.refresh();
}

export interface CacheOwner {
  userId: number;
  factoryScope: string;
  factoryIds: number[];
  permissions: string[];
}

/** `null` = không còn ai đăng nhập. Cùng người, cùng phạm vi và quyền (làm mới token) thì giữ nguyên. */
export function setCacheOwner(user: CacheOwner | null): void {
  const next = user === null ? null : JSON.stringify([user.userId, user.factoryScope, [...user.factoryIds].sort(), [...user.permissions].sort()]);
  if (next === owner) return;
  const hadOwner = owner !== null;
  owner = next;
  catalogCache.clear();
  for (const r of live) {
    r.reset();
    // Đang đăng nhập mà quyền/phạm vi đổi: thanh bên vẫn đang hiện nên tải lại ngay. Đăng xuất thì KHÔNG gọi API nào.
    if (hadOwner && next !== null) r.refresh();
  }
}
