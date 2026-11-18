// Nhãn trạng thái nhỏ (US-ALL-06, M4b): tài khoản Hoạt động/Khóa, kết quả nhật ký, kết quả nạp, vai hệ thống…
// Màu chỉ qua vai ngữ nghĩa (success/danger/warning/info) hoặc trung tính; trạng thái luôn có NHÃN CHỮ + hình biểu tượng riêng từng tông
// (✓ tròn, ✕, tam giác !, chữ i, gạch ngang), nên không phân biệt chỉ bằng màu (AC-ALL-06.18). Biểu tượng trang trí → aria-hidden.
import type { ReactNode } from 'react';

export type ChipTone = 'success' | 'danger' | 'warning' | 'info' | 'neutral';

export const CHIP_STYLE: Record<ChipTone, string> = {
  success: 'border-success bg-success-soft text-success-soft-fg',
  danger: 'border-danger bg-danger-soft text-danger-soft-fg',
  warning: 'border-warning bg-warning-soft text-warning-soft-fg',
  info: 'border-info bg-info-soft text-info-soft-fg',
  neutral: 'border-line-strong bg-surface-muted text-fg',
};

/** Hình biểu tượng 24x24, nét 2.5 (currentColor), mỗi tông một hình. */
export const CHIP_ICON: Record<ChipTone, readonly string[]> = {
  success: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M8 12.5l2.7 2.7L16 9.5'],
  danger: ['M6 6l12 12M18 6 6 18'],
  warning: ['M12 3 2.5 20h19L12 3z', 'M12 10v4', 'M12 17.2v.01'],
  info: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 11v5', 'M12 7.8v.01'],
  neutral: ['M5 12h14'],
};

export function StatusChip({ tone, children, className = '' }: { tone: ChipTone; children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-chip border px-2 py-0.5 text-xs font-medium ${CHIP_STYLE[tone]} ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {CHIP_ICON[tone].map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {children}
    </span>
  );
}
