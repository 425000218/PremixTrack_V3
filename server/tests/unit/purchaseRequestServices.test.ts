// Test service F08 Đề nghị mua với repository giả (không HTTP, không CSDL): thứ tự kiểm, phạm vi nhà máy (G5, AC-SUP-07), mặc định từ chối,
// "hôm nay" qua AppClock (G9). Luồng HTTP đầy đủ ở tests/e2e/purchase-request.e2e.test.ts.
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/common/errors.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import type { AppClock } from '../../src/common/time/app-clock.js';
import { toAuthUser, type SessionUser } from '../../src/modules/auth/ports.js';
import { XlsxRequestWorkbookBuilder } from '../../src/modules/purchase-request/infrastructure/excel/request-workbook.js';
import { ChangeRequestStatusService } from '../../src/modules/purchase-request/services/change-request-status.service.js';
import { CreatePurchaseRequestsService } from '../../src/modules/purchase-request/services/create-purchase-requests.service.js';
import { ExportPurchaseRequestsService } from '../../src/modules/purchase-request/services/export-purchase-requests.service.js';
import { ListPurchaseRequestsService } from '../../src/modules/purchase-request/services/list-purchase-requests.service.js';
import { fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakePurchaseRequestRepository, type FakeRequestPair } from '../support/purchaseRequestFakes.js';

const TODAY = '2026-10-23';
const pair = (factoryId: number, code: string): FakeRequestPair => ({ factoryId, factoryCode: code, materialId: 100 + factoryId, materialCode: `M${factoryId}`, materialName: `NL ${code}` });
const PAIRS = [pair(1, 'DN'), pair(2, 'BD')];

const planner: SessionUser = fakeUser(3, 'plan', 'PLANNER', 'x').user;
// Tài khoản có phạm vi ASSIGNED chỉ nhà máy 2 (BD) — kiểm G5 dù vai trò thật không có purchase-request.* (lớp an toàn ở service).
const assigned: SessionUser = { ...fakeUser(4, 'fac', 'FACTORY', 'x', [2]).user };

function setup() {
  const repo = new FakePurchaseRequestRepository(PAIRS, [], (id) => (id === assigned.userId ? [2] : []));
  const clock = new FakeClock(Date.parse(`${TODAY}T03:00:00Z`)) as unknown as AppClock;
  const audit = new RecordingAuditWriter();
  return {
    repo,
    audit,
    create: new CreatePurchaseRequestsService(repo, clock),
    status: new ChangeRequestStatusService(repo),
    list: new ListPurchaseRequestsService(repo),
    exporter: new ExportPurchaseRequestsService(repo, new XlsxRequestWorkbookBuilder(), audit, clock),
  };
}
const body = (factoryId: number, materialId: number, requestedQtyKg: number, extra: Record<string, unknown> = {}) => ({ lines: [{ factoryId, materialId, requestedQtyKg, ...extra }] });
const input = (user: SessionUser, b: Record<string, unknown>) => ({ user, ipAddress: '10.0.0.1', body: b });

describe('CreatePurchaseRequestsService (AC-SUP-07.2)', () => {
  it('ngày tạo là "hôm nay" của AppClock; mã đánh theo ngày đó; trạng thái SENT', async () => {
    const { create, repo } = setup();
    const [r] = await create.execute(input(planner, body(1, 101, 1000, { needByDate: TODAY })));
    expect(r).toMatchObject({ requestCode: 'PR261023-001', requestDate: TODAY, requestStatus: 'SENT', requestedQtyKg: 1000, createdByName: 'plan' });
    expect(repo.audit.map((a) => a.action)).toEqual(['purchase-request.create']);
  });

  it('dữ liệu sai → 400 trước khi gọi repository (không gọi SP)', async () => {
    const { create, repo } = setup();
    await expect(create.execute(input(planner, body(1, 101, 0)))).rejects.toBeInstanceOf(ValidationError);
    await expect(create.execute(input(planner, body(1, 101, 10, { needByDate: '2026-10-22' })))).rejects.toBeInstanceOf(ValidationError);
    expect(repo.createCalls).toBe(0);
  });

  it('G5, AC-SUP-07: tài khoản ASSIGNED tạo cho nhà máy ngoài phạm vi → 403, không gọi SP, không ghi dòng nào (kể cả dòng hợp lệ đứng trước)', async () => {
    const { create, repo } = setup();
    const lines = { lines: [{ factoryId: 2, materialId: 102, requestedQtyKg: 100 }, { factoryId: 1, materialId: 101, requestedQtyKg: 100 }] };
    await expect(create.execute(input(assigned, lines))).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.createCalls).toBe(0);
    expect(repo.requests).toHaveLength(0);
    await expect(create.execute(input(assigned, body(2, 102, 100)))).resolves.toHaveLength(1);
  });
});

describe('ChangeRequestStatusService (AC-SUP-07.3, AC-SUP-07.4)', () => {
  it('thứ tự kiểm: 400 dữ liệu → 404 không có → 403 ngoài phạm vi → 409 trạng thái cuối', async () => {
    const { status, repo } = setup();
    const sentBd = repo.seed(PAIRS[1]);
    const sentDn = repo.seed(PAIRS[0]);
    const done = repo.seed(PAIRS[1], { requestStatus: 'CANCELLED' });
    const change = (user: SessionUser, id: number, b: Record<string, unknown>) => status.execute({ ...input(user, b), requestId: id });

    await expect(change(planner, sentBd.requestId, { status: 'MATCHED' })).rejects.toBeInstanceOf(ValidationError);
    await expect(change(planner, 999, { status: 'CANCELLED' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(change(assigned, sentDn.requestId, { status: 'CANCELLED' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(change(planner, done.requestId, { status: 'EXPIRED' })).rejects.toBeInstanceOf(ConflictError);
    expect(repo.requests.find((r) => r.requestId === sentDn.requestId)!.requestStatus).toBe('SENT');

    const ok = await change(assigned, sentBd.requestId, { status: 'MATCHED', poNumber: 'PO-9' });
    expect(ok).toMatchObject({ requestStatus: 'MATCHED', matchedPoNumber: 'PO-9' });
    // Trạng thái cuối bất biến: đổi lần hai → 409.
    await expect(change(planner, sentBd.requestId, { status: 'CANCELLED' })).rejects.toBeInstanceOf(ConflictError);
  });
});

describe('ListPurchaseRequestsService (G5)', () => {
  it('ASSIGNED chỉ nhận nhà máy được gán; lọc nhà máy khác → 403; ALL không giới hạn', async () => {
    const { list, repo } = setup();
    repo.seed(PAIRS[0]);
    repo.seed(PAIRS[1]);
    const page = toPageRequest({ pageSize: 'all' });
    const mine = await list.execute({ user: toAuthUser(assigned), page });
    expect(mine.items.map((r) => r.factoryCode)).toEqual(['BD']);
    await expect(list.execute({ user: toAuthUser(assigned), page, factoryId: 1 })).rejects.toBeInstanceOf(ForbiddenError);
    const all = await list.execute({ user: toAuthUser(planner), page });
    expect(all.items).toHaveLength(2);
  });
});

describe('ExportPurchaseRequestsService (AC-08.04)', () => {
  it('thiếu id hoặc id ngoài phạm vi → 404; danh sách rỗng, id sai → 400; ghi nhật ký khi thành công', async () => {
    const { exporter, repo, audit } = setup();
    const a = repo.seed(PAIRS[0]);
    const b = repo.seed(PAIRS[1]);
    await expect(exporter.execute({ user: planner, ipAddress: null, ids: [] })).rejects.toBeInstanceOf(ValidationError);
    await expect(exporter.execute({ user: planner, ipAddress: null, ids: [0] })).rejects.toBeInstanceOf(ValidationError);
    await expect(exporter.execute({ user: planner, ipAddress: null, ids: [a.requestId, 999] })).rejects.toBeInstanceOf(NotFoundError);
    await expect(exporter.execute({ user: assigned, ipAddress: null, ids: [a.requestId, b.requestId] })).rejects.toBeInstanceOf(NotFoundError);
    expect(audit.entries).toHaveLength(0);

    const file = await exporter.execute({ user: planner, ipAddress: null, ids: [b.requestId, a.requestId, b.requestId] });
    expect(file).toMatchObject({ fileName: `de-nghi-mua-${TODAY}.xlsx`, rowCount: 2 });
    expect(audit.entries.map((e) => e.action)).toEqual(['purchase-request.export']);
    expect(audit.entries[0].detail).toContain('"count":2');
  });
});
