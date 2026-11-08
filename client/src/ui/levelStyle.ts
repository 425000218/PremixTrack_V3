// Dữ liệu thuần của badge mức cảnh báo (AC-ALL-06.10): lớp màu theo vai `level-*` (chỉ ba màu thương hiệu + xám) và hình biểu tượng riêng từng mức.
// Mức được phân biệt bằng NHÃN CHỮ + HÌNH DẠNG biểu tượng, không chỉ bằng màu. Đổi quy ước màu: sửa các dòng `--level-*` ở brand.css.
// Tách khỏi LevelBadge.tsx để test tĩnh (server/tests/unit/uiComponents.test.ts) nạp được mà không cần React.
export const LEVELS = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'] as const;
export type Level = (typeof LEVELS)[number];

/** Nền + chữ (+ viền) của từng mức. OVERSTOCK kiểu viền: nền thường, viền và chữ xanh. */
export const LEVEL_STYLE: Record<Level, string> = {
  CRITICAL: 'border-transparent bg-level-critical text-level-critical-fg',
  WARNING: 'border-transparent bg-level-warning text-level-warning-fg',
  BALANCED: 'border-transparent bg-level-balanced text-level-balanced-fg',
  OVERSTOCK: 'border-level-overstock-border bg-level-overstock text-level-overstock-fg',
  NO_DEMAND: 'border-line-strong bg-level-none text-level-none-fg', // viền rõ: nền xám nhạt gần trùng nền trang nên cần viền để thấy ranh giới
};

/** Cùng bảng màu nhưng có viền 1px, dùng cho khối lớn (ô tổng quan, ô bản đồ nhiệt, chú giải) để cùng kích thước giữa các mức. */
export const LEVEL_SURFACE: Record<Level, string> = Object.fromEntries(LEVELS.map((l) => [l, `border ${LEVEL_STYLE[l]}`])) as Record<Level, string>;

/** Biểu tượng 24x24, nét 2.5 (currentColor): tam giác !, thoi !, tròn dấu tích, mũi tên lên trên hai vạch, gạch ngang. */
export const LEVEL_ICON: Record<Level, readonly string[]> = {
  CRITICAL: ['M12 3 2.5 20h19L12 3z', 'M12 10v4', 'M12 17.2v.01'],
  WARNING: ['M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5z', 'M12 8v5', 'M12 16.2v.01'],
  BALANCED: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M8 12.5l2.7 2.7L16 9.5'],
  OVERSTOCK: ['M12 3v10', 'M7.5 7.5 12 3l4.5 4.5', 'M4 17h16', 'M4 21h16'],
  NO_DEMAND: ['M5 12h14'],
};

/** Bấm thẻ mức (LevelStrip): bấm mức đang chọn thì bỏ lọc (''), bấm mức khác thì chọn mức đó. Hàm thuần để test không cần React. */
export function toggleLevel(current: string, level: Level): string {
  return current === level ? '' : level;
}
