// Ô khung chờ (lớp `.skeleton` của index.css, AC-ALL-06.35; dùng ở Vị thế từ UI-5, AC-POS-01.79): khối nhấp nháy độ mờ, không gradient,
// ẩn với trình đọc màn hình. Vùng chứa tự đặt `aria-busy` và một dòng chữ "Đang tải…" cho trình đọc màn hình.
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" data-skeleton className={`skeleton ${className}`} />;
}
