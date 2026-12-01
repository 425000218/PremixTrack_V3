// Vạch ba bước của TO (AC-LOC-04.6): Tạo → Xuất → Nhận, vẽ từ trạng thái hiển thị server đã tính (BR-43); không đọc ngày, không tính lại (G3).
// PARTIAL = có dòng đã nhận và có dòng chưa xuất, không dòng nào đang đi đường (transferDisplayStatus ở server), nên cả Xuất lẫn Nhận mới một phần.
import type { TransferDisplayStatus } from './transferApi';

export type StepFill = 'done' | 'partial' | 'todo';

const STEPS: Record<TransferDisplayStatus, readonly [StepFill, StepFill, StepFill]> = {
  NOT_SHIPPED: ['done', 'todo', 'todo'],
  IN_TRANSIT: ['done', 'done', 'todo'],
  PARTIAL: ['done', 'partial', 'partial'],
  RECEIVED: ['done', 'done', 'done'],
};

export const transferSteps = (status: TransferDisplayStatus): readonly [StepFill, StepFill, StepFill] => STEPS[status];
