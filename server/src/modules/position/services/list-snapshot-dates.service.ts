// Use case: các ngày chốt đã nạp On Hand, mới nhất trước (đặc tả 5.4). Mọi người đã đăng nhập đều xem được (không lộ số liệu nhà máy).
import { Inject, Injectable } from '@nestjs/common';
import { POSITION_REPOSITORY, type PositionRepository } from '../ports.js';

@Injectable()
export class ListSnapshotDatesService {
  constructor(@Inject(POSITION_REPOSITORY) private readonly positions: PositionRepository) {}

  execute(): Promise<string[]> {
    return this.positions.listSnapshotDates();
  }
}
