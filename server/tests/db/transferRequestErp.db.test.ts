// test:db của bước T2 "Đồng ý tạo TO" (F09, US-SUP-14; BR-67 → BR-70) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK.
// CHỈ CHẠY ĐƯỢC SAU KHI chủ dự án chạy migration 010 và các SP của bước T2. Ngày thử năm 2099; mã nhà máy, nguyên liệu bắt đầu bằng "ZZ"; số TO thử bắt đầu bằng "ZZTO".
// SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là thao tác CUỐI của một withRollback riêng.
// Hai kết nối chạy song song THẬT cần commit dữ liệu nên không chạy ở đây (G8): ca AC-SUP-14.12 kiểm hai lần xác nhận nối tiếp, khóa UPDLOCK, HOLDLOCK kiểm tĩnh.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const D1 = '2099-03-10';
const NEED_BY = '2099-03-25';
const TX_DATE = '2099-03-20';
const SHIP = '2099-03-23';
const TO_NO = 'ZZTO/99000001';

type Row = Record<string, unknown>;
type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;
async function exec(tx: Transaction, procedure: string, inputs: Inputs = {}) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute(`dbo.${procedure}`);
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);
const insertId = async (tx: Transaction, query: string) => (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
const bad = (e: unknown) => e as { number?: number; message: string };
const iso = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);

/** Nhà máy ZZR1 (f1), ZZR2 (f2, người dùng thử gán), ZZR3 (f3); nguyên liệu ZZ95 (m1), ZZ96 (m2). Mọi cặp đang theo dõi. Một lần nạp ONHAND ngày D1. */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ95', N'ZZ Vitamin tạo TO', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ96', N'ZZ Khoáng tạo TO', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR1', N'ZZRK1', N'ZZ tạo TO NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR2', N'ZZRK2', N'ZZ tạo TO NM 2', N'NORTH')`);
  const f3 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZR3', N'ZZRK3', N'ZZ tạo TO NM 3', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_to_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử tạo TO', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f2}, ${m1}, 1), (${f3}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m2}, 1), (${f3}, ${m2}, 1)`);
  await run(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) VALUES (N'ONHAND', '${D1}', N'zz_onhand_to.xlsx', ${user})`);
  return { m1, m2, f1, f2, f3, user };
}
type Seed = Awaited<ReturnType<typeof seed>>;

async function createRequest(tx: Transaction, s: Seed, over: { from?: number; to?: number; m?: number; kg?: number } = {}) {
  const res = await exec(tx, 'usp_TransferRequest_Create', {
    RequestDate: [sql.Date, D1],
    FromFactoryID: [sql.Int, over.from ?? s.f1],
    ToFactoryID: [sql.Int, over.to ?? s.f2],
    MaterialID: [sql.Int, over.m ?? s.m1],
    RequestedQtyKg: [sql.Decimal(18, 0), over.kg ?? 600],
    NeedByDate: [sql.Date, NEED_BY],
    ActorUserID: [sql.Int, s.user],
    ActorUsername: [sql.NVarChar(50), 'zz_to_user'],
    IpAddress: [sql.NVarChar(45), '10.0.0.9'],
  });
  const row = res.recordset[0] as { TransferRequestID: number; RequestCode: string };
  return { id: row.TransferRequestID, code: row.RequestCode };
}
const actor = (s: Seed): Inputs => ({
  ActorUserID: [sql.Int, s.user],
  ActorUsername: [sql.NVarChar(50), 'zz_to_user'],
  IpAddress: [sql.NVarChar(45), '10.0.0.9'],
});
const beginApprove = (tx: Transaction, s: Seed, id: number, planned: string | null = SHIP) =>
  exec(tx, 'usp_TransferRequest_BeginApprove', { TransferRequestID: [sql.Int, id], PlannedShipDate: [sql.Date, planned], ...actor(s) });
const confirm = (tx: Transaction, s: Seed, id: number, over: { no?: string | null; txDate?: string | null; planned?: string | null; replay?: boolean } = {}) =>
  exec(tx, 'usp_TransferRequest_ConfirmErpTransfer', {
    TransferRequestID: [sql.Int, id],
    TransferNumber: [sql.NVarChar(30), over.no === undefined ? TO_NO : over.no],
    TransactionDate: [sql.Date, over.txDate === undefined ? TX_DATE : over.txDate],
    PlannedShipDate: [sql.Date, over.planned === undefined ? SHIP : over.planned],
    IdempotentReplay: [sql.Bit, over.replay ?? false],
    ...actor(s),
  });
const logFailure = (tx: Transaction, s: Seed, id: number, code: string | null, over: { erp?: string; no?: string } = {}) =>
  exec(tx, 'usp_TransferRequest_LogErpFailure', {
    TransferRequestID: [sql.Int, id],
    ErrorCode: [sql.NVarChar(50), code],
    ErpErrorCode: [sql.NVarChar(50), over.erp ?? null],
    TransferNumber: [sql.NVarChar(30), over.no ?? null],
    ...actor(s),
  });
const changeStatus = (tx: Transaction, s: Seed, id: number, status: string, no: string | null = null) =>
  exec(tx, 'usp_TransferRequest_ChangeStatus', { TransferRequestID: [sql.Int, id], NewStatus: [sql.NVarChar(10), status], TransferNumber: [sql.NVarChar(30), no], ...actor(s) });

const requestRow = async (tx: Transaction, id: number) =>
  (await run(tx, `SELECT RequestStatus, MatchedTransferNumber, PlannedShipDate FROM dbo.fact_Transfer_Request WHERE TransferRequestID = ${id}`)).recordset[0] as Row;
const toRows = async (tx: Transaction, no: string) =>
  (await run(tx, `SELECT t.TransferNumber, t.MaterialID, t.FromFactoryID, t.ToFactoryID, t.TransferStatus, t.ShippedDate, t.ReceivedDate, t.TransferQtyKg, t.ShippedQtyKg, t.BatchID, b.BatchType, b.SnapshotDate
                  FROM dbo.fact_Internal_Transfer t JOIN dbo.sys_Import_Batch b ON b.BatchID = t.BatchID WHERE t.TransferNumber = N'${no}'`)).recordset as Row[];
const audits = async (tx: Transaction, id: number) =>
  (await run(tx, `SELECT Action, Result, Detail FROM dbo.sys_Audit_Log WHERE EntityType = N'fact_Transfer_Request' AND EntityKey = N'${id}' ORDER BY AuditID`)).recordset as { Action: string; Result: string; Detail: string }[];

/** Lần nạp TRANSFER ngày chốt `date` chứa một dòng TO, ghi qua usp_Import_Transfer thật (BR-19a). */
async function importTo(tx: Transaction, s: Seed, date: string, status: 'Created' | 'Shipped' | 'Received', no = TO_NO, shipped: string | null = null, received: string | null = null) {
  const batch = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '${date}', N'zz_to_${date}.xlsx', ${s.user})`);
  const t = new sql.Table('dbo.ImportTransferList');
  t.columns.add('TransferNumber', sql.NVarChar(30), { nullable: false });
  t.columns.add('MaterialID', sql.Int, { nullable: false });
  t.columns.add('FromFactoryID', sql.Int, { nullable: false });
  t.columns.add('ToFactoryID', sql.Int, { nullable: false });
  t.columns.add('TransferStatus', sql.NVarChar(10), { nullable: false });
  t.columns.add('ShippedDate', sql.Date, { nullable: true });
  t.columns.add('ReceivedDate', sql.Date, { nullable: true });
  t.columns.add('TransferQtyKg', sql.Decimal(18, 0), { nullable: false });
  t.columns.add('ShippedQtyKg', sql.Decimal(18, 0), { nullable: false });
  t.columns.add('ReceivedQtyKg', sql.Decimal(18, 0), { nullable: false });
  t.columns.add('PostedQtyKg', sql.Decimal(18, 0), { nullable: false });
  t.columns.add('ScrappedQtyKg', sql.Decimal(18, 0), { nullable: false });
  const dateOf = (v: string | null) => (v === null ? null : new Date(`${v}T00:00:00Z`));
  t.rows.add(no, s.m1, s.f1, s.f2, status, dateOf(shipped), dateOf(received), 600, status === 'Created' ? 0 : 600, status === 'Received' ? 600 : 0, 0, 0);
  const res = await exec(tx, 'usp_Import_Transfer', { BatchID: [sql.Int, batch], Rows: [sql.TVP, t] });
  return { batch, counts: res.recordset[0] as { InsertedRows: number; UpdatedRows: number; KeptNewerRows: number } };
}

describe.skipIf(!dbConfigured)('Đồng ý tạo TO (US-SUP-14) trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  // ---------------- Migration 010 ----------------
  it('AC-SUP-14.29: PlannedShipDate là DATE NULL; CK_Batch_Type có ERP_API và vẫn được tin cậy', async () => {
    const col = await pool.request().query<{ is_nullable: boolean; type: string }>(
      `SELECT c.is_nullable, t.name AS type FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id
       WHERE c.object_id = OBJECT_ID(N'dbo.fact_Transfer_Request') AND c.name = N'PlannedShipDate'`,
    );
    expect(col.recordset).toEqual([{ is_nullable: true, type: 'date' }]);
    const ck = await pool.request().query<{ definition: string; is_not_trusted: boolean }>(
      `SELECT definition, is_not_trusted FROM sys.check_constraints WHERE name = N'CK_Batch_Type' AND parent_object_id = OBJECT_ID(N'dbo.sys_Import_Batch')`,
    );
    expect(ck.recordset[0].definition).toContain('ERP_API');
    expect(ck.recordset[0].is_not_trusted).toBe(false);
  });

  it('AC-SUP-14.29: CK_Batch_Type nhận ERP_API, từ chối loại lạ → 547', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await run(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, TotalRows, ValidRows, ImportedBy) VALUES (N'ERP_API', '${TX_DATE}', N'ERP_API:ZZ', 1, 1, ${s.user})`);
      return run(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) VALUES (N'ERP_XYZ', '${TX_DATE}', N'zz', ${s.user})`).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(547);
    expect(bad(err).message).toContain('CK_Batch_Type');
  });

  it('AC-SUP-14.29: đề nghị mới có PlannedShipDate NULL; usp_TransferRequest_List trả cột này ở CUỐI', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    const res = await exec(tx, 'usp_TransferRequest_List', { TransferRequestID: [sql.Int, r.id] });
    const row = (res.recordsets as unknown as Row[][])[1][0];
    expect(Object.keys(row).at(-1)).toBe('PlannedShipDate');
    expect(row.PlannedShipDate).toBeNull();
  }));

  // ---------------- usp_TransferRequest_BeginApprove ----------------
  it('AC-SUP-14.2: BeginApprove lưu ngày xuất dự kiến, đề nghị vẫn SENT, chưa có dòng TO, ghi nhật ký approve và erp-send', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    const res = await beginApprove(tx, s, r.id);
    expect(res.recordset[0]).toMatchObject({ TransferRequestID: r.id, RequestCode: r.code, RequestStatus: 'SENT', FromFactoryCode: 'ZZR1', ToFactoryCode: 'ZZR2', MaterialCode: 'ZZ95', RequestedQtyKg: 600 });
    const row = await requestRow(tx, r.id);
    expect([row.RequestStatus, row.MatchedTransferNumber, iso(row.PlannedShipDate)]).toEqual(['SENT', null, SHIP]);
    const log = (await audits(tx, r.id)).filter((a) => a.Action !== 'transfer-request.create');
    expect(log.map((a) => [a.Action, a.Result])).toEqual([['transfer-request.approve', 'SUCCESS'], ['transfer-request.erp-send', 'SUCCESS']]);
    expect(JSON.parse(log[0].Detail)).toEqual({ old: { plannedShipDate: null }, new: { plannedShipDate: SHIP } });
    expect(JSON.parse(log[1].Detail)).toEqual({ requestCode: r.code, plannedShipDate: SHIP });
  }));

  it.each(['MATCHED', 'EXPIRED', 'CANCELLED'])('AC-SUP-14.5: Đồng ý đề nghị đang %s → 50409', async (status) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      await changeStatus(tx, s, r.id, status, status === 'MATCHED' ? TO_NO : null);
      return beginApprove(tx, s, r.id).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it('AC-SUP-14.5: Đồng ý đề nghị không tồn tại → 50404', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return beginApprove(tx, s, 2_000_000_000).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50404);
  });

  it('AC-SUP-14.4: BeginApprove thiếu ngày xuất dự kiến → 50400', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      return beginApprove(tx, s, r.id, null).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
  });

  // ---------------- usp_TransferRequest_ConfirmErpTransfer ----------------
  it('AC-SUP-14.2, AC-SUP-14.29: Confirm trong một lần gọi: MATCHED, dòng TO Created gắn lần ghi ERP_API đúng quy ước, nhật ký SUCCESS', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    const res = await confirm(tx, s, r.id);
    const out = res.recordset[0] as Row;
    expect(out).toMatchObject({ TransferRequestID: r.id, TransferNumber: TO_NO, TransferRowInserted: true });
    expect(iso(out.PlannedShipDate)).toBe(SHIP);
    const row = await requestRow(tx, r.id);
    expect([row.RequestStatus, row.MatchedTransferNumber]).toEqual(['MATCHED', TO_NO]);
    const [to, ...more] = await toRows(tx, TO_NO);
    expect(more).toHaveLength(0);
    expect(to).toMatchObject({ MaterialID: s.m1, FromFactoryID: s.f1, ToFactoryID: s.f2, TransferStatus: 'Created', ShippedDate: null, ReceivedDate: null, TransferQtyKg: 600, ShippedQtyKg: 0, BatchType: 'ERP_API', BatchID: out.BatchID });
    expect(iso(to.SnapshotDate)).toBe(TX_DATE);
    const batch = (await run(tx, `SELECT * FROM dbo.sys_Import_Batch WHERE BatchID = ${Number(out.BatchID)}`)).recordset[0] as Row;
    expect(batch).toMatchObject({ BatchType: 'ERP_API', CutoffDate: null, FileName: `ERP_API:${r.code}`, TotalRows: 1, ValidRows: 1, ErrorRows: 0, ImportedBy: s.user });
    const last = (await audits(tx, r.id)).at(-1)!;
    expect([last.Action, last.Result]).toEqual(['transfer-request.erp-result', 'SUCCESS']);
    expect(JSON.parse(last.Detail)).toEqual({
      old: { requestStatus: 'SENT', matchedTransferNumber: null, plannedShipDate: SHIP },
      new: { requestStatus: 'MATCHED', matchedTransferNumber: TO_NO, plannedShipDate: SHIP },
      idempotentReplay: false,
    });
  }));

  it('AC-SUP-14.11 (Q-109): lần đầu FAILURE rồi gửi lại ngày khác: V3 lưu ngày ERP trả về, nhật ký giữ cả FAILURE và SUCCESS, một dòng TO', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id, SHIP);
    await logFailure(tx, s, r.id, 'ERP_TIMEOUT');
    expect((await requestRow(tx, r.id)).RequestStatus).toBe('SENT');
    await beginApprove(tx, s, r.id, '2099-03-24'); // người dùng chọn ngày khác khi bấm lại
    expect(iso((await requestRow(tx, r.id)).PlannedShipDate)).toBe('2099-03-24');
    await confirm(tx, s, r.id, { planned: SHIP, replay: true }); // ERP giữ ngày của lần đầu
    const row = await requestRow(tx, r.id);
    expect([row.RequestStatus, iso(row.PlannedShipDate)]).toEqual(['MATCHED', SHIP]);
    expect(await toRows(tx, TO_NO)).toHaveLength(1);
    const results = (await audits(tx, r.id)).filter((a) => a.Action === 'transfer-request.erp-result');
    expect(results.map((a) => a.Result)).toEqual(['FAILURE', 'SUCCESS']);
    expect(JSON.parse(results[1].Detail).idempotentReplay).toBe(true);
  }));

  it('AC-SUP-14.11: Confirm không có ngày ERP thì giữ ngày đã lưu', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    await confirm(tx, s, r.id, { planned: null });
    expect(iso((await requestRow(tx, r.id)).PlannedShipDate)).toBe(SHIP);
  }));

  it('AC-SUP-14.12: lần xác nhận thứ hai của cùng đề nghị → 50409', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      await beginApprove(tx, s, r.id);
      await beginApprove(tx, s, r.id); // người thứ hai cũng qua bước 1 vì đề nghị còn SENT
      await confirm(tx, s, r.id);
      return confirm(tx, s, r.id).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it('AC-SUP-14.13 (Q-108): đề nghị đã hủy trong lúc chờ ERP: Confirm → 50409', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      await beginApprove(tx, s, r.id);
      await changeStatus(tx, s, r.id, 'CANCELLED');
      return confirm(tx, s, r.id).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it('AC-SUP-14.13 (Q-108): ghi FAILURE kèm số TO cho đề nghị đã hủy để xử lý tay, trạng thái giữ CANCELLED', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    await changeStatus(tx, s, r.id, 'CANCELLED');
    await logFailure(tx, s, r.id, 'ERP_TO_ORPHANED', { no: TO_NO });
    expect((await requestRow(tx, r.id)).RequestStatus).toBe('CANCELLED');
    expect(JSON.parse((await audits(tx, r.id)).at(-1)!.Detail)).toEqual({ errorCode: 'ERP_TO_ORPHANED', erpErrorCode: null, transferNumber: TO_NO });
  }));

  it('AC-SUP-14.12 (BR-65): số TO đã gắn đề nghị MATCHED khác → 50409', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const a = await createRequest(tx, s);
      const b = await createRequest(tx, s, { kg: 100 });
      await confirm(tx, s, a.id);
      await beginApprove(tx, s, b.id);
      return confirm(tx, s, b.id).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it.each([
    ['khác tuyến', (s: Seed) => ({ from: s.f3, to: s.f2, m: s.m1 })],
    ['khác nguyên liệu', (s: Seed) => ({ from: s.f1, to: s.f2, m: s.m2 })],
  ])('AC-SUP-14.23: số TO đã có trong V3 nhưng %s (MOCK_SV đặt lại bộ đếm) → 50409, không ghi đè', async (_name, build) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await importTo(tx, s, '2099-03-01', 'Created'); // TO cũ: ZZR1 → ZZR2, ZZ95
      const r = await createRequest(tx, s, build(s));
      await beginApprove(tx, s, r.id);
      return confirm(tx, s, r.id).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
  });

  it.each([
    ['thiếu số TO', { no: null }],
    ['số TO toàn khoảng trắng', { no: '   ' }],
    ['thiếu ngày giao dịch', { txDate: null }],
  ])('AC-SUP-14.10: Confirm %s → 50400', async (_name, over) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      await beginApprove(tx, s, r.id);
      return confirm(tx, s, r.id, over).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
  });

  // ---------------- File TO nạp sau (BR-70) ----------------
  it('AC-SUP-14.22: file cũ hơn giữ dòng ERP_API; file cùng ngày chốt và mới hơn ghi đè đúng dòng, không thêm dòng', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    await confirm(tx, s, r.id);

    const older = await importTo(tx, s, '2099-03-19', 'Shipped', TO_NO, '2099-03-19');
    expect(older.counts).toEqual({ InsertedRows: 0, UpdatedRows: 0, KeptNewerRows: 1 });
    expect((await toRows(tx, TO_NO))[0]).toMatchObject({ TransferStatus: 'Created', BatchType: 'ERP_API' });

    const same = await importTo(tx, s, TX_DATE, 'Created');
    expect(same.counts).toEqual({ InsertedRows: 0, UpdatedRows: 1, KeptNewerRows: 0 });
    expect((await toRows(tx, TO_NO))[0]).toMatchObject({ TransferStatus: 'Created', BatchType: 'TRANSFER', BatchID: same.batch });

    const newer = await importTo(tx, s, SHIP, 'Shipped', TO_NO, SHIP);
    expect(newer.counts).toEqual({ InsertedRows: 0, UpdatedRows: 1, KeptNewerRows: 0 });
    const rows = await toRows(tx, TO_NO);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ TransferStatus: 'Shipped', ShippedQtyKg: 600, BatchID: newer.batch });
    expect((await requestRow(tx, r.id)).RequestStatus).toBe('MATCHED');
  }));

  it('AC-SUP-14.23: file đã đưa TO vào trước khi có phản hồi ERP: không thêm dòng, không lùi trạng thái, không tạo lần ghi ERP_API, đề nghị vẫn MATCHED', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    const file = await importTo(tx, s, SHIP, 'Shipped', TO_NO, SHIP);
    const out = (await confirm(tx, s, r.id)).recordset[0] as Row;
    expect(out).toMatchObject({ BatchID: null, TransferRowInserted: false });
    const rows = await toRows(tx, TO_NO);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ TransferStatus: 'Shipped', BatchType: 'TRANSFER', BatchID: file.batch });
    expect((await requestRow(tx, r.id)).RequestStatus).toBe('MATCHED');
    const erpBatches = await run(tx, `SELECT COUNT(*) AS n FROM dbo.sys_Import_Batch WHERE FileName = N'ERP_API:${r.code}'`);
    expect(erpBatches.recordset[0].n).toBe(0);
  }));

  // ---------------- Lần ghi ERP_API không lộ ra nơi đọc lần nạp (Q-118) ----------------
  it('AC-SUP-14.24: ngày chốt mới nhất, lần nạp mới nhất không đổi; Lịch sử nạp và chi tiết lần nạp không có ERP_API; Danh sách TO vẫn thấy TO', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    const readAll = async () => ({
      freshness: iso(((await exec(tx, 'usp_DataFreshness_Get')).recordset[0] as Row).LatestSnapshotDate),
      latest: ((await exec(tx, 'usp_Import_GetLatest')).recordset as Row[]).map((x) => [x.BatchType, iso(x.LatestSnapshotDate)]),
    });
    const before = await readAll();
    const out = (await confirm(tx, s, r.id, { txDate: '2099-12-31' })).recordset[0] as Row; // ngày giao dịch lớn hơn mọi ngày chốt đã nạp
    expect(await readAll()).toEqual(before);

    const history = async (inputs: Inputs) => {
      const sets = (await exec(tx, 'usp_Import_ListBatches', inputs)).recordsets as unknown as Row[][];
      return { total: Number(sets[0][0].TotalItems), rows: sets[1] };
    };
    expect((await history({ Search: [sql.NVarChar(100), 'ERP_API:'] })).total).toBe(0);
    expect((await history({ BatchType: [sql.NVarChar(12), 'ERP_API'] })).total).toBe(0);
    expect((await history({ ImportedBy: [sql.NVarChar(50), 'zz_to_user'] })).rows.map((x) => x.BatchType)).toEqual(['ONHAND']);

    const issues = (await exec(tx, 'usp_Import_ListIssues', { BatchID: [sql.Int, out.BatchID] })).recordsets as unknown as Row[][];
    expect(issues[0]).toHaveLength(0); // Service trả 404

    const transfers = (await exec(tx, 'usp_Transfer_List', { Search: [sql.NVarChar(100), TO_NO] })).recordsets as unknown as Row[][];
    expect(Number(transfers[0][0].TotalItems)).toBe(1);
    expect(iso(transfers[0][0].SnapshotDate)).toBe(before.freshness);
    expect(transfers[1][0]).toMatchObject({ TransferNumber: TO_NO, TransferStatus: 'Created' });
  }));

  // ---------------- Tập 17 của usp_Position_LoadSnapshot (BR-69) ----------------
  it('AC-SUP-14.16, AC-SUP-14.21 (BR-69): tập 17 chỉ có TO Created gắn đề nghị MATCHED có ngày xuất dự kiến; tính cho cả nhà máy cho và nhà máy nhận, theo phạm vi', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const planned = await createRequest(tx, s); // ✓ TO Created, MATCHED, có ngày
    await beginApprove(tx, s, planned.id);
    await confirm(tx, s, planned.id);
    const sentOnly = await createRequest(tx, s, { kg: 11 }); // ✗ mới BeginApprove, còn SENT
    await beginApprove(tx, s, sentOnly.id);
    const manual = await createRequest(tx, s, { kg: 12 }); // ✗ khớp tay với TO từ file, không có ngày xuất dự kiến
    await importTo(tx, s, D1, 'Created', 'ZZTO/MANUAL');
    await changeStatus(tx, s, manual.id, 'MATCHED', 'ZZTO/MANUAL');
    const shipped = await createRequest(tx, s, { kg: 13 }); // ✗ file đã báo Shipped: BR-20 tiếp quản
    await beginApprove(tx, s, shipped.id);
    await confirm(tx, s, shipped.id, { no: 'ZZTO/SHIPPED' });
    await importTo(tx, s, SHIP, 'Shipped', 'ZZTO/SHIPPED', SHIP);

    const load = async (factoryId: number | null, onlyUserId: number | null = null) => {
      const res = await exec(tx, 'usp_Position_LoadSnapshot', {
        SnapshotDate: [sql.Date, D1], FactoryID: [sql.Int, factoryId], MaterialID: [sql.Int, s.m1], OnlyUserID: [sql.Int, onlyUserId],
      });
      return res.recordsets as unknown as Row[][];
    };
    const all = await load(null);
    expect(all).toHaveLength(17);
    expect(all[16].map((x) => ({ ...x, PlannedShipDate: iso(x.PlannedShipDate) }))).toEqual([
      { TransferNumber: TO_NO, FromFactoryID: s.f1, ToFactoryID: s.f2, MaterialID: s.m1, TransferQtyKg: 600, PlannedShipDate: SHIP },
    ]);
    expect((await load(s.f1))[16]).toHaveLength(1); // nhà máy cho
    expect((await load(s.f2))[16]).toHaveLength(1); // nhà máy nhận
    expect((await load(s.f3))[16]).toHaveLength(0); // không liên quan
    expect((await load(null, s.user))[16]).toHaveLength(1); // tài khoản gán ZZR2 thấy TO đến nhà máy của mình
    // Tập 16 chỉ còn đề nghị SENT: TO đã MATCHED không bị tính hai lần (AC-SUP-14.19).
    expect(all[15].map((x) => x.SentQtyKg)).toEqual([11]);
  }));

  // ---------------- usp_TransferRequest_LogErpFailure ----------------
  it('AC-SUP-14.8, AC-SUP-14.9: LogErpFailure ghi FAILURE kèm mã lỗi, đề nghị vẫn SENT, không có dòng TO', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    expect((await logFailure(tx, s, r.id, 'ERP_REJECTED', { erp: 'BUSINESS_RULE' })).recordset[0]).toEqual({ TransferRequestID: r.id });
    expect((await requestRow(tx, r.id)).RequestStatus).toBe('SENT');
    expect(await toRows(tx, TO_NO)).toHaveLength(0);
    const last = (await audits(tx, r.id)).at(-1)!;
    expect([last.Action, last.Result]).toEqual(['transfer-request.erp-result', 'FAILURE']);
    expect(JSON.parse(last.Detail)).toEqual({ errorCode: 'ERP_REJECTED', erpErrorCode: 'BUSINESS_RULE', transferNumber: null });
  }));

  it('AC-SUP-14.8: LogErpFailure đề nghị không có → 50404; thiếu mã lỗi → 50400', async () => {
    const missing = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return logFailure(tx, s, 2_000_000_000, 'ERP_TIMEOUT').catch((e: unknown) => e);
    });
    expect(bad(missing).number).toBe(50404);
    const noCode = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      return logFailure(tx, s, r.id, '  ').catch((e: unknown) => e);
    });
    expect(bad(noCode).number).toBe(50400);
  });

  // ---------------- usp_TransferRequest_GetTimeline ----------------
  it('AC-SUP-14.25, AC-SUP-14.26: GetTimeline trả đề nghị, nhật ký theo thứ tự (mỗi lần gửi một mục), dòng TO; không trả IpAddress', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await createRequest(tx, s);
    await beginApprove(tx, s, r.id);
    await logFailure(tx, s, r.id, 'ERP_TIMEOUT');
    await beginApprove(tx, s, r.id);
    await confirm(tx, s, r.id);
    const sets = (await exec(tx, 'usp_TransferRequest_GetTimeline', { TransferRequestID: [sql.Int, r.id] })).recordsets as unknown as Row[][];
    expect(sets).toHaveLength(3);
    expect(sets[0][0]).toMatchObject({ RequestCode: r.code, RequestStatus: 'MATCHED', MatchedTransferNumber: TO_NO, FromFactoryID: s.f1, ToFactoryID: s.f2, CreatedByName: 'zz_to_user' });
    expect(sets[1].map((a) => [a.Action, a.Result])).toEqual([
      ['transfer-request.create', 'SUCCESS'],
      ['transfer-request.approve', 'SUCCESS'],
      ['transfer-request.erp-send', 'SUCCESS'],
      ['transfer-request.erp-result', 'FAILURE'],
      ['transfer-request.approve', 'SUCCESS'],
      ['transfer-request.erp-send', 'SUCCESS'],
      ['transfer-request.erp-result', 'SUCCESS'],
    ]);
    expect(Object.keys(sets[1][0])).not.toContain('IpAddress');
    expect(sets[2].map((t) => [t.TransferNumber, t.TransferStatus, t.TransferQtyKg])).toEqual([[TO_NO, 'Created', 600]]);
  }));

  it('AC-SUP-14.25: GetTimeline đề nghị chưa có số TO thì tập TO rỗng; đề nghị không có → 50404', async () => {
    await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const r = await createRequest(tx, s);
      const sets = (await exec(tx, 'usp_TransferRequest_GetTimeline', { TransferRequestID: [sql.Int, r.id] })).recordsets as unknown as Row[][];
      expect(sets[2]).toHaveLength(0);
    });
    const err = await withRollback(pool, (tx) => exec(tx, 'usp_TransferRequest_GetTimeline', { TransferRequestID: [sql.Int, 2_000_000_000] }).catch((e: unknown) => e));
    expect(bad(err).number).toBe(50404);
  });
});
