// Nút dùng chung (US-ALL-06, M3): 5 kiểu (thêm `ghostDanger` 30/11/2026, AC-ADM-01.5), 2 cỡ, trạng thái đang xử lý. Lớp màu nằm ở styles.ts; ở đây chỉ ghép.
// Đang xử lý (`loading`) = khóa nút + `aria-busy` + vòng quay; nhãn giữ nguyên nên không cần chuỗi mới. Mặc định type="button" để nút trong form không tự gửi.
import type { ButtonHTMLAttributes } from 'react';
import { BUTTON, BUTTON_DANGER, BUTTON_GHOST, BUTTON_GHOST_DANGER, BUTTON_PRIMARY } from './styles';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ghostDanger';
export type ButtonSize = 'sm' | 'md';

export const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: BUTTON_PRIMARY,
  secondary: BUTTON,
  ghost: BUTTON_GHOST,
  danger: BUTTON_DANGER,
  ghostDanger: BUTTON_GHOST_DANGER,
};

// `sm` thu chiều cao ở màn rộng; ở màn hẹp styles.ts vẫn giữ ≥ 40px.
const SIZE: Record<ButtonSize, string> = { sm: 'py-1', md: '' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({ variant = 'secondary', size = 'md', loading = false, disabled, className = '', type = 'button', children, ...rest }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={`${BUTTON_VARIANT[variant]} ${SIZE[size]} ${className}`} {...rest}>
      {loading && (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 animate-spin motion-reduce:animate-none" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      )}
      {children}
    </button>
  );
}
