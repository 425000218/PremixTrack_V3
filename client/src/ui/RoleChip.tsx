// Chip vai trò dùng chung (AC-ADM-01.5 màn Tài khoản, AC-ADM-04.10 màn Phân quyền): bốn vai trò gốc mỗi vai một màu nền nhạt theo token,
// vai trò tự tạo ở "Phân quyền" dùng màu trung tính. Chỉ để nhận diện nhanh; chữ trong chip (tên hoặc mã vai trò) luôn đọc được, phần còn lại ở tooltip,
// nên không phân biệt chỉ bằng màu. Màu chỉ qua tên vai trò của brand.css.
import type { ReactNode } from 'react';

export const ROLE_CHIP: Record<string, string> = {
  ADMIN: 'border-primary bg-primary-tint text-primary',
  PLANNER: 'border-info bg-info-soft text-info-soft-fg',
  FACTORY: 'border-success bg-success-soft text-success-soft-fg',
};
export const ROLE_CHIP_OTHER = 'border-line-strong bg-surface-muted text-fg';

/** Lớp màu của chip theo mã vai trò. */
export function roleChipClass(roleCode: string): string {
  return ROLE_CHIP[roleCode] ?? ROLE_CHIP_OTHER;
}

export function RoleChip({ roleCode, title, children, className = '' }: { roleCode: string; title?: string; children: ReactNode; className?: string }) {
  return (
    <span title={title} className={`inline-block whitespace-nowrap rounded-chip border px-2 py-0.5 text-xs font-medium ${roleChipClass(roleCode)} ${className}`}>
      {children}
    </span>
  );
}
