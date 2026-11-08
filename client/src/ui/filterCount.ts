// Đếm bộ lọc đang bật cho nút "Bộ lọc (n)" của FilterCard (AC-POS-01.15). Hàm thuần: bộ lọc "đang bật" là giá trị khác rỗng
// (mặc định của mọi ô lọc là ''); `ignore` bỏ các khóa không tính (ví dụ ngày chốt = mới nhất là mặc định).
export function countActiveFilters(filters: object, ignore: readonly string[] = []): number {
  return Object.entries(filters).filter(([k, v]) => !ignore.includes(k) && v !== '' && v !== undefined).length;
}
