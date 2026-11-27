// Use case: hàng tổng của bảng Vị thế (AC-POS-01.69 → .70). Cùng tham số lọc, tìm như GET /position; tính trên MỌI dòng khớp (bỏ qua
// trang, sắp xếp) bằng hàm thuần summarizePositions (G3). Phạm vi nhà máy (G5) kiểm trong LoadPositionRowsService như bảng.
import { Inject, Injectable } from '@nestjs/common';
import { summarizePositions, type PositionSummary } from '../domain/positionSummary.js';
import { ListPositionService, type ListPositionInput } from './list-position.service.js';

@Injectable()
export class SummarizePositionService {
  constructor(@Inject(ListPositionService) private readonly list: ListPositionService) {}

  async execute(input: ListPositionInput): Promise<PositionSummary & { snapshotDate: string }> {
    const { rows, snapshotDate } = await this.list.filtered(input);
    return { ...summarizePositions(rows, snapshotDate), snapshotDate };
  }
}
