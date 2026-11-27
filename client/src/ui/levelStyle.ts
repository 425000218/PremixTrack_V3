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

/**
 * Bấm thẻ mức (LevelStrip, AC-POS-01.72): mức chưa chọn thì thêm vào lựa chọn, đang chọn thì bỏ. Kết quả luôn theo thứ tự LEVELS, nên cùng một
 * lựa chọn cho cùng một URL bất kể thứ tự bấm. Hàm thuần để test không cần React.
 */
export function toggleLevel(current: readonly Level[], level: Level): Level[] {
  return LEVELS.filter((l) => (l === level ? !current.includes(l) : current.includes(l)));
}

/** Chuỗi mức trên URL ("CRITICAL,WARNING") → danh sách mức theo thứ tự LEVELS, không trùng; giá trị lạ bị bỏ (server vẫn kiểm lại). */
export function parseLevels(value: string | null | undefined): Level[] {
  const wanted = (value ?? '').split(',').map((s) => s.trim());
  return LEVELS.filter((l) => wanted.includes(l));
}

/**
 * Nhãn mức theo FE (AC-POS-01.62): nền nhạt, chữ đậm màu, viền mảnh. Nguy cấp rose, Cảnh báo hổ phách, ba mức còn lại xám (Không nhu cầu đậm hơn một chút).
 * Màu ở token `mc-*` của brand.css (sáng và tối); mức vẫn được phân biệt bằng nhãn chữ + biểu tượng, không chỉ bằng màu. Bỏ kiểu nền đặc chữ trắng của LEVEL_STYLE
 * ở nhãn; LEVEL_STYLE, LEVEL_SURFACE vẫn dùng cho ô tổng quan, bản đồ nhiệt của Bảng điều khiển.
 */
export const LEVEL_BADGE: Record<Level, string> = {
  CRITICAL: 'border-mc-critical-line bg-mc-critical-bg text-mc-critical-fg',
  WARNING: 'border-mc-warning-line bg-mc-warning-bg text-mc-warning-fg',
  BALANCED: 'border-mc-neutral-line bg-mc-neutral-bg text-mc-neutral-fg',
  OVERSTOCK: 'border-mc-neutral-line bg-mc-neutral-bg text-mc-neutral-fg',
  NO_DEMAND: 'border-mc-neutral-line bg-mc-none-bg text-mc-neutral-fg',
};

/** Chip trên thẻ đếm theo mức (TILE_CHIP của FE): rose, hổ phách, lục, lam, xám. Token `mt-*`. */
export const LEVEL_TILE: Record<Level, string> = {
  CRITICAL: 'bg-mt-critical-bg text-mt-critical-fg',
  WARNING: 'bg-mt-warning-bg text-mt-warning-fg',
  BALANCED: 'bg-mt-balanced-bg text-mt-balanced-fg',
  OVERSTOCK: 'bg-mt-overstock-bg text-mt-overstock-fg',
  NO_DEMAND: 'bg-mt-none-bg text-mt-none-fg',
};

/**
 * Nền dòng bảng Vị thế (ROW_TONE của FE; AC-POS-01.64): chỉ Nguy cấp, Cảnh báo. Nền đặt lên MỌI ô (`[&>td]`, kể cả ô cố định, nên màu phải đục), rê chuột đậm hơn,
 * vạch 4 px mép trái là viền trái của ô đầu (cùng ô cố định nên không lệch). Mức khác: không lớp thêm.
 */
export const LEVEL_ROW: Partial<Record<Level, string>> = {
  CRITICAL: '[&>td]:bg-mr-critical-bg hover:[&>td]:bg-mr-critical-hover [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-mr-critical-stripe',
  WARNING: '[&>td]:bg-mr-warning-bg hover:[&>td]:bg-mr-warning-hover [&>td:first-child]:border-l-4 [&>td:first-child]:border-l-mr-warning-stripe',
};
