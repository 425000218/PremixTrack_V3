// Dòng lệnh khóa trả ra API: bản ghi thô của SP + trạng thái suy ra từ EndDate (BR-28, domain blockStatus). Không công thức khác.
import { blockStatus, type BlockStatus } from '../domain/blockRules.js';
import type { BlockRecord } from '../ports.js';

export interface BlockView extends BlockRecord {
  status: BlockStatus;
}

export const toBlockView = (record: BlockRecord): BlockView => ({ ...record, status: blockStatus(record.endDate) });
