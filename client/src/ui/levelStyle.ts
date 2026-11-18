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

/** Tên biểu tượng `lucide-react` của từng mức (AC-ALL-06.30; bảng tên → hình ở ui/LevelBadge.tsx): tròn !, tam giác !, tròn dấu tích, tròn mũi tên lên, tròn gạch ngang. Năm hình khác nhau để không chỉ phân biệt bằng màu. */
export const LEVEL_ICON: Record<Level, readonly string[]> = {
  CRITICAL: ['CircleAlert'],
  WARNING: ['TriangleAlert'],
  BALANCED: ['CircleCheck'],
  OVERSTOCK: ['CircleArrowUp'],
  NO_DEMAND: ['CircleMinus'],
};

/** Bấm thẻ mức (LevelStrip): bấm mức đang chọn thì bỏ lọc (''), bấm mức khác thì chọn mức đó. Hàm thuần để test không cần React. */
export function toggleLevel(current: string, level: Level): string {
  return current === level ? '' : level;
}
