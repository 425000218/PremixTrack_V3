// Thứ tự mặc định "giảm dần theo số" của danh sách đề nghị mua, đề nghị điều chuyển và TO (chủ dự án yêu cầu 01/12/2026;
// AC-SUP-07.37, AC-SUP-13.12, AC-LOC-04.8). Service chạy thật với repository giả; DTO và giao diện chỉ đọc mã nguồn dạng văn bản
// (CI server không cài thư viện của client).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toPageRequest, type PaginationQueryDto } from '../../src/common/pagination/pagination.js';
import type { AppClock } from '../../src/common/time/app-clock.js';
import type { AuthUser } from '../../src/modules/auth/domain/AuthUser.js';
import type { GetSystemConfigService } from '../../src/modules/master-data/services/get-system-config.service.js';
import { ListPurchaseRequestsService } from '../../src/modules/purchase-request/services/list-purchase-requests.service.js';
import { ListTransfersService } from '../../src/modules/transfer/services/list-transfers.service.js';
import type { TransferRepository, TransferListFilter } from '../../src/modules/transfer/ports.js';
import type { ErpTransferGateway } from '../../src/modules/transfer-request/ports.js';
import { ListTransferRequestsService } from '../../src/modules/transfer-request/services/list-transfer-requests.service.js';
import { FakePurchaseRequestRepository } from '../support/purchaseRequestFakes.js';
import { FakeTransferRequestRepository } from '../support/transferRequestFakes.js';

const pair = (factoryId: number, factoryCode: string) => ({ factoryId, factoryCode, materialId: 101, materialCode: 'M1', materialName: 'NL 1' });
const DN = pair(1, 'DN');
const BD = pair(2, 'BD');
const user: AuthUser = { userId: 1, factoryScope: 'ALL', factoryIds: [] } as unknown as AuthUser;
const page = (query: PaginationQueryDto = {}) => toPageRequest({ pageSize: 'all', ...query });
const source = (path: string) => readFileSync(resolve(__dirname, '../../..', path), 'utf8').replace(/\r\n/g, '\n');

// Seed cố ý theo thứ tự lệch: dòng tạo SAU (createdAt lớn hơn) mang số NHỎ hơn, nên sắp theo ngày tạo sẽ ra thứ tự khác.
const NUMBERS = ['261101-002', '261201-001', '261101-001'];

describe('AC-SUP-07.37: đề nghị mua mặc định giảm dần theo số đề nghị', () => {
  function setup() {
    const repo = new FakePurchaseRequestRepository([DN], [], () => []);
    for (const n of NUMBERS) repo.seed(DN, { requestCode: `PR${n}` });
    const service = new ListPurchaseRequestsService(repo);
    return async (query?: PaginationQueryDto) => (await service.execute({ user, page: page(query) })).items.map((r) => r.requestCode);
  }

  it('AC-SUP-07.37: không truyền sort → số lớn trước, kể cả khi order để mặc định "asc"', async () => {
    expect(await setup()()).toEqual(['PR261201-001', 'PR261101-002', 'PR261101-001']);
  });

  it('AC-SUP-07.37: có sort rõ ràng thì tôn trọng cột và chiều người dùng chọn', async () => {
    const list = setup();
    expect(await list({ sort: 'requestCode', order: 'asc' })).toEqual(['PR261101-001', 'PR261101-002', 'PR261201-001']);
    expect(await list({ sort: 'createdAt', order: 'desc' })).toEqual(['PR261101-001', 'PR261201-001', 'PR261101-002']);
  });
});

describe('AC-SUP-13.12: đề nghị điều chuyển mặc định giảm dần theo số đề nghị', () => {
  function setup() {
    const repo = new FakeTransferRequestRepository([DN, BD], () => []);
    for (const n of NUMBERS) repo.seed(DN, BD, { requestCode: `TR${n}` });
    const service = new ListTransferRequestsService(
      repo,
      { isConfigured: () => false } as unknown as ErpTransferGateway,
      { execute: async () => ({ transferLeadDays: 2 }) } as unknown as GetSystemConfigService,
      { today: () => '2026-12-01' } as unknown as AppClock,
    );
    return async (query?: PaginationQueryDto) => (await service.execute({ user, page: page(query) })).items.map((r) => r.requestCode);
  }

  it('AC-SUP-13.12: không truyền sort → số lớn trước', async () => {
    expect(await setup()()).toEqual(['TR261201-001', 'TR261101-002', 'TR261101-001']);
  });

  it('AC-SUP-13.12: có sort rõ ràng thì tôn trọng cột và chiều người dùng chọn', async () => {
    const list = setup();
    expect(await list({ sort: 'requestCode', order: 'asc' })).toEqual(['TR261101-001', 'TR261101-002', 'TR261201-001']);
    expect(await list({ sort: 'createdAt', order: 'desc' })).toEqual(['TR261101-001', 'TR261201-001', 'TR261101-002']);
  });
});

describe('AC-LOC-04.8: danh sách TO mặc định giảm dần theo số TO', () => {
  // Việc sắp do SP làm; ở đây kiểm đúng tham số service đưa xuống repository (SP đã có nhánh transferNumber cả hai chiều).
  async function filterFor(query?: PaginationQueryDto) {
    const calls: TransferListFilter[] = [];
    const repo = {
      list: async (filter: TransferListFilter) => {
        calls.push(filter);
        return { items: [], totalItems: 0, context: { snapshotDate: null, transitAlertDays: 7 } };
      },
    } as unknown as TransferRepository;
    await new ListTransfersService(repo).execute({ user, page: page(query) });
    return { sort: calls[0].sort, order: calls[0].order };
  }

  it('AC-LOC-04.8: không truyền sort → transferNumber giảm dần, kể cả khi order để mặc định "asc"', async () => {
    expect(await filterFor()).toEqual({ sort: 'transferNumber', order: 'desc' });
  });

  it('AC-LOC-04.8: có sort rõ ràng thì tôn trọng cột và chiều người dùng chọn', async () => {
    expect(await filterFor({ sort: 'transferNumber', order: 'asc' })).toEqual({ sort: 'transferNumber', order: 'asc' });
    expect(await filterFor({ sort: 'shippedDate', order: 'desc' })).toEqual({ sort: 'shippedDate', order: 'desc' });
  });

  it('AC-LOC-04.8: SP có nhánh giảm dần theo số TO và giữ thứ tự phụ theo mã nguyên liệu', () => {
    const sp = source('database/procedures/transfer/usp_Transfer_List.sql');
    expect(sp).toMatch(/@SortDesc = 1 AND @SortColumn = N'transferNumber'\s+THEN t\.TransferNumber END DESC/);
    expect(sp).toMatch(/t\.TransferNumber ASC,\s+m\.MaterialCode ASC/);
  });
});

describe('Mặc định của DTO và giao diện khớp nhau (mũi tên đúng cột số đề nghị)', () => {
  it.each([
    ['AC-SUP-07.37', 'server/src/modules/purchase-request/dto/purchase-request.dto.ts', "{ enum: REQUEST_SORT_COLUMNS, default: 'requestCode'", 'client/src/purchase-requests/RequestListTab.tsx'],
    ['AC-SUP-13.12', 'server/src/modules/transfer-request/dto/transfer-request.dto.ts', "{ enum: TRANSFER_REQUEST_SORT_COLUMNS, default: 'requestCode'", 'client/src/transfers/TransferRequestsTab.tsx'],
    ['AC-LOC-04.8', 'server/src/modules/transfer/dto/transfer.dto.ts', "{ enum: TRANSFER_SORT_COLUMNS, default: 'transferNumber'", 'client/src/transfers/TransferListPage.tsx'],
  ])('%s: Swagger khai mặc định cột số, bảng khởi tạo cột đó giảm dần và cột đó sắp được', (_ac, dto, declared, screen) => {
    const column = dto.endsWith('/transfer.dto.ts') ? 'transferNumber' : 'requestCode';
    expect(source(dto)).toContain(declared);
    const src = source(screen);
    expect(src).toContain(`useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: '${column}', order: 'desc'`);
    expect(src).toContain(`sortKey: '${column}'`);
  });
});
