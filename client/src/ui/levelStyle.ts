// Dữ liệu thuần của màu mức cảnh báo (AC-ALL-06.10, AC-POS-01.63): ĐÂY LÀ NƠI DUY NHẤT gán lớp màu cho mức; mọi màn (dải thẻ đếm, nhãn mức, nền dòng,
// Bảng điều khiển, Ma trận) đọc các bảng dưới đây. Tối đa 3 màu trên toàn app (chủ dự án yêu cầu 02/12/2026): xanh thương hiệu (primary: nút, liên kết,
// mục đang chọn), ĐỎ = Nguy cấp, VÀNG HỔ PHÁCH = Cảnh báo. Ba mức không cảnh báo (Cân đối, Tồn dư, Không nhu cầu) là ô TRUNG TÍNH xám (`level-neutral*`),
// phân biệt bằng NHÃN CHỮ, không bằng màu (sửa 03/12/2026: chủ dự án bỏ icon mức ở chip có chữ; icon (LEVEL_ICON) chỉ còn ở ô ma trận không có chữ mức và chú giải của nó). Giá trị màu ở brand.css (`--level-*`, `mc-*`, `mt-*`, `mr-*`).
// Tách khỏi LevelBadge.tsx để test tĩnh (server/tests/unit/uiComponents.test.ts, levelColorsFe.test.ts) nạp được mà không cần React.
export const LEVELS = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'] as const;
export type Level = (typeof LEVELS)[number];

/** Các mức có màu riêng: chỉ Nguy cấp và Cảnh báo (tối đa 3 màu, 02/12/2026). */
export const COLORED_LEVELS: readonly Level[] = ['CRITICAL', 'WARNING'];

/** Ba mức không cảnh báo: nền xám nhạt, chữ màu thường, viền mảnh (cùng một lớp cho cả ba; phân biệt bằng nhãn chữ). */
export const LEVEL_NEUTRAL = 'border-level-neutral-line bg-level-neutral text-level-neutral-fg';

/** Nền đặc + chữ (+ viền) của từng mức cho khối lớn (ô bản đồ nhiệt, chú giải ma trận): đỏ, vàng thương hiệu; còn lại trung tính. */
export const LEVEL_STYLE: Record<Level, string> = {
  CRITICAL: 'border-transparent bg-level-critical text-level-critical-fg',
  WARNING: 'border-transparent bg-level-warning text-level-warning-fg',
  BALANCED: LEVEL_NEUTRAL,
  OVERSTOCK: LEVEL_NEUTRAL,
  NO_DEMAND: LEVEL_NEUTRAL,
};

/** Cùng bảng màu nhưng có viền 1px, dùng cho khối lớn (ô bản đồ nhiệt, chú giải ma trận) để cùng kích thước giữa các mức. */
export const LEVEL_SURFACE: Record<Level, string> = Object.fromEntries(LEVELS.map((l) => [l, `border ${LEVEL_STYLE[l]}`])) as Record<Level, string>;

/** Tên biểu tượng `lucide-react` của từng mức, CHỈ cho ô ma trận (ô chỉ có số DOI) và chú giải của ma trận (sửa 03/12/2026; AC-ALL-06.30; bảng tên → hình ở ui/LevelBadge.tsx): tròn !, tam giác !, tròn dấu tích, tròn mũi tên lên, tròn gạch ngang. Năm hình khác nhau để không chỉ phân biệt bằng màu. */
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
 * Nhãn mức (AC-POS-01.62, sửa 02/12/2026): nền nhạt, chữ đậm màu, viền mảnh. Nguy cấp đỏ (rose), Cảnh báo hổ phách (token `mc-*`); ba mức còn lại trung tính.
 * Mức vẫn được phân biệt bằng nhãn chữ, không chỉ bằng màu (không icon, sửa 03/12/2026).
 */
export const LEVEL_BADGE: Record<Level, string> = {
  CRITICAL: 'border-mc-critical-line bg-mc-critical-bg text-mc-critical-fg',
  WARNING: 'border-mc-warning-line bg-mc-warning-bg text-mc-warning-fg',
  BALANCED: LEVEL_NEUTRAL,
  OVERSTOCK: LEVEL_NEUTRAL,
  NO_DEMAND: LEVEL_NEUTRAL,
};

/** Chip trên thẻ đếm theo mức (AC-POS-01.63, sửa 02/12/2026): Nguy cấp đỏ, Cảnh báo hổ phách (token `mt-*`), ba mức còn lại trung tính. Luôn viền 1px để cùng cỡ. */
export const LEVEL_TILE: Record<Level, string> = {
  CRITICAL: 'border border-transparent bg-mt-critical-bg text-mt-critical-fg',
  WARNING: 'border border-transparent bg-mt-warning-bg text-mt-warning-fg',
  BALANCED: `border ${LEVEL_NEUTRAL}`,
  OVERSTOCK: `border ${LEVEL_NEUTRAL}`,
  NO_DEMAND: `border ${LEVEL_NEUTRAL}`,
};

/**
 * Nét cung của vòng "Cơ cấu mức cặp" (Bảng điều khiển, AC-VIE-01.11): đỏ, vàng thương hiệu; ba mức trung tính là ba sắc xám đậm / vừa / nhạt
 * (token `level-mark-*`) để các cung kề nhau phân biệt được. Chú giải bên cạnh luôn có chữ + số, rê chuột / focus một mục làm cung đó nổi, nên không chỉ dựa vào sắc xám.
 */
export const LEVEL_ARC: Record<Level, string> = {
  CRITICAL: 'stroke-level-mark-critical',
  WARNING: 'stroke-level-mark-warning',
  BALANCED: 'stroke-level-mark-balanced',
  OVERSTOCK: 'stroke-level-mark-overstock',
  NO_DEMAND: 'stroke-level-mark-none',
};

/**
 * Nền dòng bảng Vị thế và bảng "Cặp cần xử lý ngay" (AC-POS-01.64): chỉ Nguy cấp, Cảnh báo. Nền đặt lên MỌI ô (`[&>td]`, kể cả ô cố định, nên màu phải đục),
 * rê chuột đậm hơn. Không vạch mép trái (chủ dự án duyệt 01/12/2026, sửa AC-POS-01.40). Ba mức trung tính: không tô nền dòng.
 */
export const LEVEL_ROW: Partial<Record<Level, string>> = {
  CRITICAL: '[&>td]:bg-mr-critical-bg hover:[&>td]:bg-mr-critical-hover',
  WARNING: '[&>td]:bg-mr-warning-bg hover:[&>td]:bg-mr-warning-hover',
};

/** Chấm màu ở chú giải và tooltip của vòng (AC-VIE-01.17): cùng token với cung tương ứng ở LEVEL_ARC. */
export const LEVEL_DOT: Record<Level, string> = {
  CRITICAL: 'bg-level-mark-critical',
  WARNING: 'bg-level-mark-warning',
  BALANCED: 'bg-level-mark-balanced',
  OVERSTOCK: 'bg-level-mark-overstock',
  NO_DEMAND: 'bg-level-mark-none',
};
