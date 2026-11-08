// Logic THUẦN của nút "Chọn cho mọi nhà máy của file" (US-SUP-11, AC-SUP-11.7; Q-075 phần 3): gom các dòng cùng một file, quyết nút bật/tắt,
// chạy PUT /imports/forecast/selection lần lượt từng nhà máy với xử lý lỗi từng phần và thử lại. Không React, không gọi API trực tiếp
// (callback `run` do giao diện truyền vào) để test trong server/tests/unit. Quyết định selectable/usage vẫn do SERVER tính (G3).
import { disabledReason, selectionBody, type DisabledReason, type RowAction } from './forecastVersionLogic';

export interface BatchRow {
  periodMonth: string;
  factoryId: number;
  factoryCode: string;
  versionDate: string;
  batchId: number;
  usage: 'SELECTED' | 'DEFAULT' | null;
  selectable: boolean;
}

/** Cùng một file = cùng tháng, cùng ngày bản, cùng đợt nạp (batchId); mỗi nhà máy có mặt trong file là một dòng. Sắp theo mã nhà máy. */
export function fileGroupOf<T extends BatchRow>(rows: T[], anchor: BatchRow): T[] {
  return rows
    .filter((r) => r.periodMonth === anchor.periodMonth && r.versionDate === anchor.versionDate && r.batchId === anchor.batchId)
    .sort((a, b) => a.factoryCode.localeCompare(b.factoryCode));
}

/**
 * Có hiện nút nhóm ở dòng này không. Bảng phân trang/lọc ở server nên nhóm trên trang có thể thiếu nhà máy: chỉ ẩn nút khi bảng đang hiện
 * đầy đủ (không lọc nhà máy, không tìm, một trang) và file chỉ có một nhà máy. Còn lại cho hiện; hộp thoại tải đủ nhóm rồi mới quyết.
 */
export function showGroupButton(groupSizeOnPage: number, view: { factoryFilter: boolean; searching: boolean; totalPages: number }): boolean {
  const complete = !view.factoryFilter && !view.searching && view.totalPages <= 1;
  return !(complete && groupSizeOnPage < 2);
}

export interface Blocker {
  factoryCode: string;
  reason: DisabledReason;
}

export interface GroupPlan<T extends BatchRow = BatchRow> {
  action: RowAction;
  /** Nhà máy sẽ được gọi PUT. */
  targets: T[];
  /** Nhà máy trong file nhưng không chọn được (chỉ với SELECT) → tắt nút, nêu rõ nhà máy nào. */
  blockers: Blocker[];
  /** Nhà máy bỏ qua vì đã ở trạng thái đích (đã chọn file này / đang mặc định). */
  skipped: T[];
  /** Nút bật được: có quyền, có ít nhất một nhà máy cần đổi và không nhà máy nào bị chặn. */
  enabled: boolean;
}

/**
 * Kế hoạch cho cả file. SELECT: mọi nhà máy của file phải `selectable` (cùng ngày bản và tháng nên thực tế cùng điều kiện, vẫn kiểm từng dòng);
 * dòng đã "Đã chọn" file này thì bỏ qua. RESET: chỉ các nhà máy đang "Đã chọn" file này; không cần selectable (về mặc định luôn được).
 */
export function planGroup<T extends BatchRow>(group: T[], action: RowAction, latestSnapshotDate: string | null, canRun: boolean): GroupPlan<T> {
  if (action === 'RESET') {
    const targets = group.filter((r) => r.usage === 'SELECTED');
    return { action, targets, blockers: [], skipped: group.filter((r) => r.usage !== 'SELECTED'), enabled: canRun && targets.length > 0 };
  }
  const blockers: Blocker[] = [];
  for (const r of group) {
    const reason = disabledReason(r, latestSnapshotDate);
    if (reason) blockers.push({ factoryCode: r.factoryCode, reason });
  }
  const targets = group.filter((r) => r.usage !== 'SELECTED');
  return { action, targets, blockers, skipped: group.filter((r) => r.usage === 'SELECTED'), enabled: canRun && blockers.length === 0 && targets.length > 0 };
}

export interface BatchFailure<T> {
  row: T;
  /** Mã HTTP của lỗi (400/403/404/409...) hoặc 0 khi không có (mạng...). */
  status: number;
  error: unknown;
}

export interface BatchResult<T> {
  done: T[];
  failed: BatchFailure<T>[];
}

const statusOf = (err: unknown): number => {
  const s = (err as { status?: unknown } | null)?.status;
  return typeof s === 'number' ? s : 0;
};

/**
 * Gọi `run` lần lượt (không song song, để mỗi nhà máy một dòng nhật ký đúng thứ tự). Lỗi một nhà máy không dừng các nhà máy sau, và các
 * nhà máy đã thành công được giữ. 401 thì dừng cả mẻ (phiên hết hạn, các nhà máy sau cũng sẽ lỗi): phần chưa chạy tính là thất bại.
 * `onProgress(đã xử lý, tổng)` gọi sau mỗi nhà máy.
 */
export async function runBatch<T extends BatchRow>(
  rows: T[],
  action: RowAction,
  run: (body: ReturnType<typeof selectionBody>) => Promise<unknown>,
  onProgress?: (processed: number, total: number) => void,
): Promise<BatchResult<T>> {
  const result: BatchResult<T> = { done: [], failed: [] };
  let aborted = false;
  for (const [i, row] of rows.entries()) {
    if (aborted) {
      result.failed.push({ row, status: 401, error: null });
    } else {
      try {
        await run(selectionBody(row, action));
        result.done.push(row);
      } catch (error) {
        const status = statusOf(error);
        result.failed.push({ row, status, error });
        if (status === 401) aborted = true;
      }
    }
    onProgress?.(i + 1, rows.length);
  }
  return result;
}

/** "Thử lại các nhà máy lỗi": chạy lại đúng các nhà máy đã lỗi, gộp kết quả với lần trước. */
export async function retryFailed<T extends BatchRow>(
  previous: BatchResult<T>,
  action: RowAction,
  run: (body: ReturnType<typeof selectionBody>) => Promise<unknown>,
  onProgress?: (processed: number, total: number) => void,
): Promise<BatchResult<T>> {
  const again = await runBatch(
    previous.failed.map((f) => f.row),
    action,
    run,
    onProgress,
  );
  return { done: [...previous.done, ...again.done], failed: again.failed };
}
