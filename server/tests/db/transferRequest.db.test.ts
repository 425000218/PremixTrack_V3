// test:db cho bảng fact_Transfer_Request, 6 SP usp_TransferRequest_*, tập 16 của usp_Position_LoadSnapshot và cột TransferLeadDays của cfg_System
// (F09 Đề nghị điều chuyển, US-SUP-13; BR-60 → BR-66; TASK-TR-DB) trên PremixTrack_V3 (G8): dữ liệu thử chèn trong transaction rồi ROLLBACK.
// CHỈ CHẠY ĐƯỢC SAU KHI chủ dự án chạy migration 009 và 6 SP (+ 3 SP đã sửa) lên PremixTrack_V3; trước đó `npm run test:db` ở file này sẽ lỗi
// "Invalid object name 'dbo.fact_Transfer_Request'" (ghi NOT_RUN ở PR). Ngày thử 2099-03-10 và 2099-03-11 (mã TR990310-nnn, TR990311-nnn không trùng
// dữ liệu thật); mã nhà máy, nguyên liệu bắt đầu bằng "ZZ"; số TO thử bắt đầu bằng "ZZTR".
// Hai request tạo cùng lúc THẬT (hai kết nối) cần commit dữ liệu nên không chạy ở đây (G8); phần tuần tự kiểm số thứ tự liên tục, còn khóa
// UPDLOCK, HOLDLOCK được kiểm tĩnh ở tests/unit/transferRequestSqlContract.test.ts.
// SP ném lỗi thì CATCH của SP ROLLBACK cả transaction bao ngoài của test: mỗi ca lỗi phải là thao tác CUỐI của một withRollback riêng.
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, dbConfigured, withRollback } from './dbSandbox.js';

const D1 = '2099-03-10';
const D2 = '2099-03-11';
const BATCH_AFTER = '2099-03-12'; // lần nạp có ngày chốt ≥ ngày tạo đề nghị (BR-65)
const BATCH_BEFORE = '2099-03-05'; // lần nạp trước ngày tạo đề nghị

type Inputs = Record<string, [sql.ISqlType | (() => sql.ISqlType), unknown]>;
async function exec(tx: Transaction, procedure: string, inputs: Inputs = {}) {
  const req = new sql.Request(tx);
  for (const [name, [type, value]] of Object.entries(inputs)) req.input(name, type as sql.ISqlType, value);
  return req.execute(`dbo.${procedure}`);
}
async function insertId(tx: Transaction, query: string): Promise<number> {
  return (await new sql.Request(tx).query<{ ID: number }>(query)).recordset[0].ID;
}
const run = (tx: Transaction, query: string) => new sql.Request(tx).query(query);
const bad = (e: unknown) => e as { number?: number; message: string };
type Row = Record<string, unknown>;

/**
 * Nhà máy ZZQ1 (f1), ZZQ2 (f2, người dùng thử gán), ZZQ3 (f3); nguyên liệu ZZ91 (m1), ZZ92 (m2).
 * Cặp đang theo dõi: (f1, m1), (f2, m1), (f3, m1), (f1, m2), (f2, m2); cặp (f3, m2) đã tắt theo dõi.
 * Tồn ngày D1 (lần nạp ONHAND): f1 5000 kg, f2 100 kg, f3 không có dòng. Hai lần nạp TRANSFER: ngày BATCH_AFTER (sau D1) và BATCH_BEFORE (trước D1).
 */
async function seed(tx: Transaction) {
  const m1 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ91', N'ZZ Vitamin điều chuyển', N'ZZ Vitamin', N'Premix')`);
  const m2 = await insertId(tx, `INSERT INTO dbo.dim_Material (MaterialCode, MaterialName, Category, MaterialGroup) OUTPUT INSERTED.MaterialID AS ID VALUES (N'ZZ92', N'ZZ Khoáng điều chuyển', N'ZZ Khoáng', N'Premix')`);
  const f1 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZQ1', N'ZZQK1', N'ZZ điều chuyển NM 1', N'SOUTH')`);
  const f2 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZQ2', N'ZZQK2', N'ZZ điều chuyển NM 2', N'NORTH')`);
  const f3 = await insertId(tx, `INSERT INTO dbo.dim_Factory (FactoryCode, WarehouseCode, FactoryName, Region) OUTPUT INSERTED.FactoryID AS ID VALUES (N'ZZQ3', N'ZZQK3', N'ZZ điều chuyển NM 3', N'NORTH')`);
  const user = await insertId(tx, `INSERT INTO dbo.sys_User (Username, PasswordHash, FullName, RoleCode)
    OUTPUT INSERTED.UserID AS ID VALUES (N'zz_tr_user', N'$2b$12$abcdefghijklmnopqrstuuJ8m8p1o0YkzW0jC4k2Jm9yQb3Qm3Zk2', N'Tài khoản thử đề nghị điều chuyển', N'FACTORY')`);
  await run(tx, `INSERT INTO dbo.sys_User_Factory (UserID, FactoryID) VALUES (${user}, ${f2})`);
  await run(tx, `INSERT INTO dbo.dim_Factory_Material (FactoryID, MaterialID, IsTracked) VALUES (${f1}, ${m1}, 1), (${f2}, ${m1}, 1), (${f3}, ${m1}, 1), (${f1}, ${m2}, 1), (${f2}, ${m2}, 1), (${f3}, ${m2}, 0)`);
  const bOnHand = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'ONHAND', '${D1}', N'zz_onhand_tr.xlsx', ${user})`);
  await run(tx, `INSERT INTO dbo.fact_Inventory_SOH (SnapshotDate, FactoryID, MaterialID, SohQtyKg, BatchID) VALUES ('${D1}', ${f1}, ${m1}, 5000, ${bOnHand}), ('${D1}', ${f2}, ${m1}, 100, ${bOnHand})`);
  const bAfter = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '${BATCH_AFTER}', N'zz_to_after.xlsx', ${user})`);
  const bBefore = await insertId(tx, `INSERT INTO dbo.sys_Import_Batch (BatchType, SnapshotDate, FileName, ImportedBy) OUTPUT INSERTED.BatchID AS ID VALUES (N'TRANSFER', '${BATCH_BEFORE}', N'zz_to_before.xlsx', ${user})`);
  return { m1, m2, f1, f2, f3, user, bAfter, bBefore };
}
type Seed = Awaited<ReturnType<typeof seed>>;

const toRow = (tx: Transaction, no: string, mat: number, from: number, to: number, batch: number) =>
  run(tx, `INSERT INTO dbo.fact_Internal_Transfer (TransferNumber, MaterialID, FromFactoryID, ToFactoryID, TransferStatus, ShippedDate, ReceivedDate, TransferQtyKg, ShippedQtyKg, ReceivedQtyKg, PostedQtyKg, BatchID)
    VALUES (N'${no}', ${mat}, ${from}, ${to}, N'Created', NULL, NULL, 1000, 0, 0, 0, ${batch})`);

interface NewReq {
  from: number;
  to: number;
  m: number;
  kg: number;
  needBy?: string;
  date?: string;
  /** Hai tham số tùy chọn của Q-120; bỏ trống thì gọi đúng kiểu API đang chạy trên production. */
  expectedSentOutKg?: number;
  auditContext?: string;
}
async function create(tx: Transaction, s: Seed, r: NewReq): Promise<{ id: number; code: string }> {
  const res = await exec(tx, 'usp_TransferRequest_Create', {
    RequestDate: [sql.Date, r.date ?? D1],
    FromFactoryID: [sql.Int, r.from],
    ToFactoryID: [sql.Int, r.to],
    MaterialID: [sql.Int, r.m],
    RequestedQtyKg: [sql.Decimal(18, 0), r.kg],
    NeedByDate: [sql.Date, r.needBy ?? '2099-03-12'],
    ActorUserID: [sql.Int, s.user],
    ActorUsername: [sql.NVarChar(50), 'zz_tr_user'],
    IpAddress: [sql.NVarChar(45), '10.0.0.9'],
    ...(r.expectedSentOutKg === undefined ? {} : { ExpectedSentOutKg: [sql.Decimal(18, 0), r.expectedSentOutKg] as Inputs[string] }),
    ...(r.auditContext === undefined ? {} : { AuditContext: [sql.NVarChar(sql.MAX), r.auditContext] as Inputs[string] }),
  });
  const row = res.recordset[0] as { TransferRequestID: number; RequestCode: string };
  return { id: row.TransferRequestID, code: row.RequestCode };
}
const changeStatus = (tx: Transaction, s: Seed, id: number, status: string | null, to: string | null = null) =>
  exec(tx, 'usp_TransferRequest_ChangeStatus', {
    TransferRequestID: [sql.Int, id],
    NewStatus: [sql.NVarChar(10), status],
    TransferNumber: [sql.NVarChar(30), to],
    ActorUserID: [sql.Int, s.user],
    ActorUsername: [sql.NVarChar(50), 'zz_tr_user'],
    IpAddress: [sql.NVarChar(45), null],
  });
async function list(tx: Transaction, p: Record<string, unknown> = {}) {
  const res = await exec(tx, 'usp_TransferRequest_List', {
    TransferRequestID: [sql.Int, p.id ?? null],
    Search: [sql.NVarChar(100), p.search ?? null],
    Status: [sql.NVarChar(10), p.status ?? null],
    FromFactoryID: [sql.Int, p.from ?? null],
    ToFactoryID: [sql.Int, p.to ?? null],
    FactoryID: [sql.Int, p.factory ?? null],
    MaterialID: [sql.Int, p.material ?? null],
    DateFrom: [sql.Date, p.dateFrom ?? '2099-01-01'], // loại dữ liệu thật (mọi ngày thật trước 2099)
    DateTo: [sql.Date, p.dateTo ?? null],
    OnlyUserID: [sql.Int, p.onlyUserId ?? null],
    SortColumn: [sql.NVarChar(30), p.sort ?? 'requestCode'],
    SortDesc: [sql.Bit, p.desc ?? false],
    Offset: [sql.Int, p.offset ?? 0],
    Limit: [sql.Int, p.limit ?? null],
  });
  const sets = res.recordsets as unknown as Row[][];
  return { total: Number(sets[0][0].TotalItems), rows: sets[1] };
}
const codes = (rows: Row[]) => rows.map((r) => r.RequestCode);
const idTable = (ids: number[]) => {
  const t = new sql.Table('dbo.IdList');
  t.columns.add('Id', sql.Int, { nullable: false, primary: true });
  for (const id of ids) t.rows.add(id);
  return t;
};
const auditOf = async (tx: Transaction, action: string, key: number) =>
  (await new sql.Request(tx).query<{ Detail: string; Result: string; Username: string }>(
    `SELECT Detail, Result, Username FROM dbo.sys_Audit_Log WHERE Action = N'${action}' AND EntityKey = N'${key}' AND EntityType = N'fact_Transfer_Request'`,
  )).recordset;

describe.skipIf(!dbConfigured)('đề nghị điều chuyển (F09) trên PremixTrack_V3', () => {
  let pool: ConnectionPool;
  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  // ---------------- Bảng, ràng buộc, cấu hình ----------------
  it('AC-SUP-13.3, AC-SUP-14.29: đủ 10 SP usp_TransferRequest_* (6 SP của F09, 4 SP Đồng ý tạo TO)', async () => {
    const r = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.procedures WHERE name LIKE N'usp[_]TransferRequest[_]%' ORDER BY name COLLATE Latin1_General_BIN`,
    );
    expect(r.recordset.map((x) => x.name)).toEqual([
      'usp_TransferRequest_BeginApprove',
      'usp_TransferRequest_ChangeStatus',
      'usp_TransferRequest_ConfirmErpTransfer',
      'usp_TransferRequest_Create',
      'usp_TransferRequest_GetForExport',
      'usp_TransferRequest_GetTimeline',
      'usp_TransferRequest_List',
      'usp_TransferRequest_ListMatchCandidates',
      'usp_TransferRequest_LoadSuggestionData',
      'usp_TransferRequest_LogErpFailure',
    ]);
  });

  it('AC-SUP-13.4: bảng có đủ 6 loại ràng buộc: PK, UNIQUE mã, 4 FK, 5 CHECK, 2 DEFAULT, chỉ mục UNIQUE có lọc, cột NOT NULL', async () => {
    const names = async (query: string) => (await pool.request().query<{ name: string }>(query)).recordset.map((x) => x.name).sort();
    const on = `parent_object_id = OBJECT_ID(N'dbo.fact_Transfer_Request')`;
    expect(await names(`SELECT name FROM sys.check_constraints WHERE ${on}`)).toEqual(
      ['CK_TrReq_Factories', 'CK_TrReq_Matched', 'CK_TrReq_NeedBy', 'CK_TrReq_Qty', 'CK_TrReq_Status'],
    );
    expect(await names(`SELECT name FROM sys.foreign_keys WHERE ${on}`)).toEqual(['FK_TrReq_From', 'FK_TrReq_Material', 'FK_TrReq_To', 'FK_TrReq_User']);
    expect(await names(`SELECT name FROM sys.default_constraints WHERE ${on}`)).toEqual(['DF_TrReq_Created', 'DF_TrReq_Status']);
    expect(await names(`SELECT name FROM sys.key_constraints WHERE ${on}`)).toEqual(['PK_fact_Transfer_Request', 'UQ_TrReq_Code']);
    const filtered = await pool.request().query<{ is_unique: boolean; filter_definition: string }>(
      `SELECT is_unique, filter_definition FROM sys.indexes WHERE name = N'UX_TrReq_MatchedTO' AND object_id = OBJECT_ID(N'dbo.fact_Transfer_Request')`,
    );
    expect(filtered.recordset).toHaveLength(1);
    expect(filtered.recordset[0].is_unique).toBe(true);
    expect(filtered.recordset[0].filter_definition).toContain('MATCHED');
    const notNull = await pool.request().query<{ name: string }>(
      `SELECT name FROM sys.columns WHERE object_id = OBJECT_ID(N'dbo.fact_Transfer_Request') AND is_nullable = 0 ORDER BY name`,
    );
    expect(notNull.recordset.map((c) => c.name)).not.toContain('MatchedTransferNumber');
    expect(notNull.recordset).toHaveLength(11); // 13 cột, chỉ MatchedTransferNumber và PlannedShipDate cho phép NULL
  });

  it('AC-SUP-13.11: cfg_System.TransferLeadDays TINYINT NOT NULL, DEFAULT 2, CHECK 0 → 30', async () => {
    const col = await pool.request().query<{ is_nullable: boolean; type: string }>(
      `SELECT c.is_nullable, t.name AS type FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id
       WHERE c.object_id = OBJECT_ID(N'dbo.cfg_System') AND c.name = N'TransferLeadDays'`,
    );
    expect(col.recordset).toEqual([{ is_nullable: false, type: 'tinyint' }]);
    const df = await pool.request().query<{ definition: string }>(
      `SELECT definition FROM sys.default_constraints WHERE name = N'DF_cfg_TransferLead' AND parent_object_id = OBJECT_ID(N'dbo.cfg_System')`,
    );
    expect(df.recordset[0].definition).toContain('2');
    const ck = await pool.request().query<{ definition: string }>(
      `SELECT definition FROM sys.check_constraints WHERE name = N'CK_cfg_TransferLead' AND parent_object_id = OBJECT_ID(N'dbo.cfg_System')`,
    );
    expect(ck.recordset[0].definition).toMatch(/0.*30/);
  });

  it.each([
    ['kg = 0', 'CK_TrReq_Qty', (s: Seed) => ({ from: s.f1, to: s.f2, qty: 0, need: D2, status: 'SENT', no: null })],
    ['nhà máy cho trùng nhà máy nhận', 'CK_TrReq_Factories', (s: Seed) => ({ from: s.f1, to: s.f1, qty: 10, need: D2, status: 'SENT', no: null })],
    ['ngày cần trước ngày tạo', 'CK_TrReq_NeedBy', (s: Seed) => ({ from: s.f1, to: s.f2, qty: 10, need: '2099-03-09', status: 'SENT', no: null })],
    ['trạng thái ngoài SENT / MATCHED / EXPIRED / CANCELLED', 'CK_TrReq_Status', (s: Seed) => ({ from: s.f1, to: s.f2, qty: 10, need: D2, status: 'DONE', no: null })],
    ['MATCHED không có số TO', 'CK_TrReq_Matched', (s: Seed) => ({ from: s.f1, to: s.f2, qty: 10, need: D2, status: 'MATCHED', no: null })],
  ])('AC-SUP-13.4: CHECK chặn %s → lỗi 547 nêu %s', async (_name, constraint, build) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const v = build(s);
      return new sql.Request(tx)
        .input('from', sql.Int, v.from).input('to', sql.Int, v.to).input('m', sql.Int, s.m1).input('qty', sql.Decimal(18, 0), v.qty)
        .input('need', sql.Date, v.need).input('status', sql.NVarChar(10), v.status).input('no', sql.NVarChar(30), v.no).input('u', sql.Int, s.user)
        .query(`INSERT INTO dbo.fact_Transfer_Request (RequestCode, RequestDate, FromFactoryID, ToFactoryID, MaterialID, RequestedQtyKg, NeedByDate, RequestStatus, MatchedTransferNumber, CreatedBy)
                VALUES (N'TR990310-900', '${D1}', @from, @to, @m, @qty, @need, @status, @no, @u)`)
        .catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(547);
    expect(bad(err).message).toContain(constraint);
  });

  it('AC-SUP-13.8: UNIQUE có lọc — hai đề nghị MATCHED cùng số TO → 2601; số TO của đề nghị CANCELLED không bị chặn', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const insert = (code: string, status: string, no: string | null) =>
        run(tx, `INSERT INTO dbo.fact_Transfer_Request (RequestCode, RequestDate, FromFactoryID, ToFactoryID, MaterialID, RequestedQtyKg, NeedByDate, RequestStatus, MatchedTransferNumber, CreatedBy)
                 VALUES (N'${code}', '${D1}', ${s.f1}, ${s.f2}, ${s.m1}, 10, '${D2}', N'${status}', ${no === null ? 'NULL' : `N'${no}'`}, ${s.user})`);
      await insert('TR990310-901', 'MATCHED', 'ZZTR-777');
      await insert('TR990310-902', 'SENT', null); // nhiều dòng SENT không có số TO: không bị chặn
      await insert('TR990310-903', 'SENT', null);
      return insert('TR990310-904', 'MATCHED', 'ZZTR-777').catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(2601);
  });

  it('AC-SUP-13.3: UNIQUE mã đề nghị — trùng RequestCode → 2627', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const insert = (code: string) =>
        run(tx, `INSERT INTO dbo.fact_Transfer_Request (RequestCode, RequestDate, FromFactoryID, ToFactoryID, MaterialID, RequestedQtyKg, NeedByDate, CreatedBy)
                 VALUES (N'${code}', '${D1}', ${s.f1}, ${s.f2}, ${s.m1}, 10, '${D2}', ${s.user})`);
      await insert('TR990310-905');
      return insert('TR990310-905').catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(2627);
  });

  // ---------------- usp_TransferRequest_Create ----------------
  it('AC-SUP-13.3: tạo → mã TR990310-001, -002; qua ngày khác đánh lại từ 001; trạng thái SENT; nhật ký transfer-request.create cùng transaction (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    const b = await create(tx, s, { from: s.f1, to: s.f3, m: s.m1, kg: 300, needBy: '2099-03-20' });
    const c = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 50, date: D2, needBy: D2 });
    expect([a.code, b.code, c.code]).toEqual(['TR990310-001', 'TR990310-002', 'TR990311-001']);
    const { rows } = await list(tx, { search: 'TR9903' });
    expect(rows.map((r) => [r.RequestCode, r.RequestStatus, r.RequestedQtyKg, r.FromFactoryCode, r.ToFactoryCode, r.MatchedTransferNumber, r.CreatedByName])).toEqual([
      ['TR990310-001', 'SENT', 600, 'ZZQ1', 'ZZQ2', null, 'zz_tr_user'],
      ['TR990310-002', 'SENT', 300, 'ZZQ1', 'ZZQ3', null, 'zz_tr_user'],
      ['TR990311-001', 'SENT', 50, 'ZZQ1', 'ZZQ2', null, 'zz_tr_user'],
    ]);
    const [entry, ...rest] = await auditOf(tx, 'transfer-request.create', a.id);
    expect(rest).toHaveLength(0);
    expect(entry.Result).toBe('SUCCESS');
    expect(JSON.parse(entry.Detail)).toEqual({
      old: null,
      new: { requestCode: 'TR990310-001', requestDate: D1, fromFactoryId: s.f1, toFactoryId: s.f2, materialId: s.m1, requestedQtyKg: 600, needByDate: '2099-03-12', requestStatus: 'SENT' },
    });
  }));

  it.each([
    ['số kg = 0', (s: Seed) => ({ from: s.f1, to: s.f2, m: s.m1, kg: 0 })],
    ['số kg âm', (s: Seed) => ({ from: s.f1, to: s.f2, m: s.m1, kg: -5 })],
    ['nhà máy cho trùng nhà máy nhận', (s: Seed) => ({ from: s.f1, to: s.f1, m: s.m1, kg: 10 })],
    ['ngày cần trước ngày tạo', (s: Seed) => ({ from: s.f1, to: s.f2, m: s.m1, kg: 10, needBy: '2099-03-09' })],
    ['nhà máy cho không tồn tại', (s: Seed) => ({ from: 2_000_000_000, to: s.f2, m: s.m1, kg: 10 })],
    ['nhà máy nhận không tồn tại', (s: Seed) => ({ from: s.f1, to: 2_000_000_000, m: s.m1, kg: 10 })],
    ['nguyên liệu không tồn tại', (s: Seed) => ({ from: s.f1, to: s.f2, m: 2_000_000_000, kg: 10 })],
    ['cặp của nhà máy cho không theo dõi (ZZ92 ở ZZQ3 đã tắt)', (s: Seed) => ({ from: s.f3, to: s.f1, m: s.m2, kg: 10 })],
    ['cặp của nhà máy nhận không theo dõi (ZZ92 ở ZZQ3 đã tắt)', (s: Seed) => ({ from: s.f1, to: s.f3, m: s.m2, kg: 10 })],
  ])('AC-SUP-13.4: tạo %s → 50400, không ghi dòng nào', async (_name, build) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return create(tx, s, build(s)).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
    const n = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.fact_Transfer_Request WHERE RequestCode LIKE N'TR9903%'`);
    expect(n.recordset[0].n).toBe(0);
  });

  // ---------------- usp_TransferRequest_LoadSuggestionData, tập 16 của usp_Position_LoadSnapshot ----------------
  it('AC-SUP-13.1, AC-SUP-13.2: LoadSuggestionData — cặp đang theo dõi kèm tồn ngày chốt (NULL nếu không có dòng), tổng SENT đi và đến, bỏ CANCELLED', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    await create(tx, s, { from: s.f1, to: s.f3, m: s.m1, kg: 300 });
    const cancelled = await create(tx, s, { from: s.f2, to: s.f1, m: s.m1, kg: 50 });
    await changeStatus(tx, s, cancelled.id, 'CANCELLED');
    await create(tx, s, { from: s.f1, to: s.f2, m: s.m2, kg: 77 }); // nguyên liệu khác: không lẫn vào ZZ91
    const res = await exec(tx, 'usp_TransferRequest_LoadSuggestionData', { SnapshotDate: [sql.Date, D1], MaterialID: [sql.Int, s.m1] });
    const [pairs, out, inn] = res.recordsets as unknown as Row[][];
    expect(pairs.map((p) => [p.FactoryCode, p.SohQtyKg])).toEqual([['ZZQ1', 5000], ['ZZQ2', 100], ['ZZQ3', null]]);
    expect(out).toEqual([{ FactoryID: s.f1, SentQtyKg: 900 }]);
    expect(inn).toEqual([{ FactoryID: s.f2, SentQtyKg: 600 }, { FactoryID: s.f3, SentQtyKg: 300 }].sort((x, y) => x.FactoryID - y.FactoryID));
  }));

  it('AC-SUP-13.1: LoadSuggestionData — nguyên liệu không có → 50404; thiếu ngày chốt → 50400', async () => {
    const e404 = await withRollback(pool, (tx) =>
      exec(tx, 'usp_TransferRequest_LoadSuggestionData', { SnapshotDate: [sql.Date, D1], MaterialID: [sql.Int, 2_000_000_000] }).catch((e: unknown) => e),
    );
    expect(bad(e404).number).toBe(50404);
    const e400 = await withRollback(pool, (tx) =>
      exec(tx, 'usp_TransferRequest_LoadSuggestionData', { SnapshotDate: [sql.Date, null], MaterialID: [sql.Int, 1] }).catch((e: unknown) => e),
    );
    expect(bad(e400).number).toBe(50400);
  });

  it('AC-SUP-13.5 (BR-62): usp_Position_LoadSnapshot trả thêm tập 16 = tổng SENT ĐẾN từng cặp; 15 tập đầu vẫn có; CANCELLED không tính; phạm vi @OnlyUserID', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    await create(tx, s, { from: s.f3, to: s.f2, m: s.m1, kg: 100 });
    await create(tx, s, { from: s.f1, to: s.f3, m: s.m1, kg: 300 });
    const dropped = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 999 });
    await changeStatus(tx, s, dropped.id, 'CANCELLED');
    const load = async (onlyUserId: number | null) => {
      const res = await exec(tx, 'usp_Position_LoadSnapshot', {
        SnapshotDate: [sql.Date, D1], FactoryID: [sql.Int, null], MaterialID: [sql.Int, s.m1], OnlyUserID: [sql.Int, onlyUserId],
      });
      return res.recordsets as unknown as Row[][];
    };
    const all = await load(null);
    expect(all).toHaveLength(17);
    const inbound = (sets: Row[][]) => sets[15].map((r) => [r.FactoryID, r.MaterialID, r.SentQtyKg]).sort();
    expect(inbound(all)).toEqual([[s.f2, s.m1, 700], [s.f3, s.m1, 300]].sort());
    const mine = await load(s.user); // người dùng gán ZZQ2: chỉ cặp của ZZQ2
    expect(inbound(mine)).toEqual([[s.f2, s.m1, 700]]);
  }));

  // ---------------- usp_TransferRequest_List, usp_TransferRequest_GetForExport ----------------
  /** Bốn đề nghị: r1 f1→f2 m1 600 (SENT), r2 f1→f3 m1 300 (SENT), r3 f2→f1 m2... không có cặp nên dùng m1: f3→f1 m1 50 (CANCELLED), r4 f1→f2 m2 70 (SENT). */
  async function four(tx: Transaction, s: Seed) {
    const r1 = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    const r2 = await create(tx, s, { from: s.f1, to: s.f3, m: s.m1, kg: 300 });
    const r3 = await create(tx, s, { from: s.f3, to: s.f1, m: s.m1, kg: 50 });
    await changeStatus(tx, s, r3.id, 'CANCELLED');
    const r4 = await create(tx, s, { from: s.f1, to: s.f2, m: s.m2, kg: 70 });
    return { r1, r2, r3, r4 };
  }

  it('AC-SUP-13.9: List — TotalItems, phân trang (10, 2 + trang 2, Tất cả), sắp xếp (kg tăng, giảm), cột lạ vẫn có thứ tự ổn định', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await four(tx, s);
    const all = await list(tx, { limit: null });
    expect(all.total).toBe(4);
    expect(codes(all.rows)).toEqual([r.r1.code, r.r2.code, r.r3.code, r.r4.code]);
    const page2 = await list(tx, { limit: 2, offset: 2 });
    expect(page2.total).toBe(4); // tổng không phụ thuộc trang
    expect(codes(page2.rows)).toEqual([r.r3.code, r.r4.code]);
    expect(codes((await list(tx, { limit: 10 })).rows)).toHaveLength(4);
    expect((await list(tx, { sort: 'requestedQtyKg', desc: false })).rows.map((x) => x.RequestedQtyKg)).toEqual([50, 70, 300, 600]);
    expect((await list(tx, { sort: 'requestedQtyKg', desc: true })).rows.map((x) => x.RequestedQtyKg)).toEqual([600, 300, 70, 50]);
    expect((await list(tx, { sort: 'toFactoryCode', desc: false })).rows.map((x) => x.ToFactoryCode)).toEqual(['ZZQ1', 'ZZQ2', 'ZZQ2', 'ZZQ3']);
    expect((await list(tx, { sort: 'khong-ton-tai' })).rows).toHaveLength(4);
  }));

  it('AC-SUP-13.9: List — lọc trạng thái, nhà máy cho, nhà máy nhận, một trong hai bên (chi tiết cặp), nguyên liệu, khoảng ngày; tìm theo mã và theo mã, tên nguyên liệu', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await four(tx, s);
    expect(codes((await list(tx, { status: 'CANCELLED' })).rows)).toEqual([r.r3.code]);
    expect(codes((await list(tx, { status: 'SENT' })).rows)).toEqual([r.r1.code, r.r2.code, r.r4.code]);
    expect(codes((await list(tx, { from: s.f1 })).rows)).toEqual([r.r1.code, r.r2.code, r.r4.code]);
    expect(codes((await list(tx, { to: s.f2 })).rows)).toEqual([r.r1.code, r.r4.code]);
    expect(codes((await list(tx, { factory: s.f3 })).rows)).toEqual([r.r2.code, r.r3.code]); // f3 là bên nhận của r2, bên cho của r3
    expect(codes((await list(tx, { material: s.m2 })).rows)).toEqual([r.r4.code]);
    expect((await list(tx, { dateFrom: D2 })).rows).toHaveLength(0);
    expect((await list(tx, { dateFrom: D1, dateTo: D1 })).rows).toHaveLength(4);
    expect(codes((await list(tx, { search: r.r2.code })).rows)).toEqual([r.r2.code]);
    expect(codes((await list(tx, { search: 'ZZ92' })).rows)).toEqual([r.r4.code]); // mã nguyên liệu
    expect(codes((await list(tx, { search: 'Khoáng' })).rows)).toEqual([r.r4.code]); // tên nguyên liệu
    expect((await list(tx, { search: '50%_' })).rows).toHaveLength(0); // ký tự đại diện LIKE bị thoát
    expect((await list(tx, { id: r.r2.id })).rows.map((x) => x.TransferRequestID)).toEqual([r.r2.id]);
  }));

  it('AC-SUP-13.10 (BR-66): List và GetForExport với @OnlyUserID chỉ trả đề nghị có bên cho HOẶC bên nhận là nhà máy gán (ZZQ2)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await four(tx, s);
    const mine = await list(tx, { onlyUserId: s.user });
    expect(mine.total).toBe(2);
    expect(codes(mine.rows)).toEqual([r.r1.code, r.r4.code]); // r2 (f1→f3) và r3 (f3→f1) không chạm ZZQ2
    const ids = [r.r1.id, r.r2.id, r.r3.id, r.r4.id];
    const exp = async (onlyUserId: number | null) =>
      ((await exec(tx, 'usp_TransferRequest_GetForExport', { Ids: [sql.TVP, idTable(ids)], OnlyUserID: [sql.Int, onlyUserId] })).recordset as unknown as Row[]);
    expect(codes(await exp(s.user))).toEqual([r.r1.code, r.r4.code]);
    expect(codes(await exp(null))).toEqual([r.r1.code, r.r2.code, r.r3.code, r.r4.code]);
  }));

  it('AC-SUP-13.6: GetForExport — theo mã tăng dần, đủ cột (nhà máy cho, nhà máy nhận, NL, kg, ngày cần, trạng thái, số TO); id lạ bị bỏ', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const r = await four(tx, s);
    const res = await exec(tx, 'usp_TransferRequest_GetForExport', { Ids: [sql.TVP, idTable([r.r4.id, r.r1.id, 2_000_000_000])], OnlyUserID: [sql.Int, null] });
    const rows = res.recordset as unknown as Row[];
    expect(rows.map((x) => [x.RequestCode, x.FromFactoryCode, x.ToFactoryCode, x.MaterialCode, x.MaterialName, x.RequestedQtyKg, x.RequestStatus, x.MatchedTransferNumber])).toEqual([
      [r.r1.code, 'ZZQ1', 'ZZQ2', 'ZZ91', 'ZZ Vitamin điều chuyển', 600, 'SENT', null],
      [r.r4.code, 'ZZQ1', 'ZZQ2', 'ZZ92', 'ZZ Khoáng điều chuyển', 70, 'SENT', null],
    ]);
    expect(rows[0].NeedByDate).toBeInstanceOf(Date);
    expect(rows[0].RequestDate).toBeInstanceOf(Date);
  }));

  // ---------------- usp_TransferRequest_ListMatchCandidates ----------------
  it('AC-SUP-13.7 (BR-65): ứng viên khớp = cùng NL, cùng kho đi, cùng kho đến, lần nạp có ngày chốt ≥ ngày tạo, số TO chưa gắn đề nghị MATCHED khác', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const req = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    await toRow(tx, 'ZZTR-001', s.m1, s.f1, s.f2, s.bAfter); // ✓
    await toRow(tx, 'ZZTR-006', s.m1, s.f1, s.f2, s.bAfter); // ✓ (sau đó bị đề nghị khác chiếm)
    await toRow(tx, 'ZZTR-002', s.m1, s.f1, s.f2, s.bBefore); // ✗ lần nạp trước ngày tạo
    await toRow(tx, 'ZZTR-003', s.m2, s.f1, s.f2, s.bAfter); // ✗ nguyên liệu khác
    await toRow(tx, 'ZZTR-004', s.m1, s.f2, s.f1, s.bAfter); // ✗ ngược chiều
    await toRow(tx, 'ZZTR-005', s.m1, s.f1, s.f3, s.bAfter); // ✗ kho đến khác
    const candidates = async () =>
      ((await exec(tx, 'usp_TransferRequest_ListMatchCandidates', { TransferRequestID: [sql.Int, req.id] })).recordset as unknown as Row[]);
    const first = await candidates();
    expect(first.map((c) => c.TransferNumber)).toEqual(['ZZTR-001', 'ZZTR-006']);
    expect(first[0]).toMatchObject({ MaterialCode: 'ZZ91', FromFactoryCode: 'ZZQ1', ToFactoryCode: 'ZZQ2', TransferStatus: 'Created', TransferQtyKg: 1000 });
    expect(first[0].BatchSnapshotDate).toBeInstanceOf(Date);
    // Đề nghị khác (cùng tuyến) khớp ZZTR-006 → ZZTR-006 không còn là ứng viên của đề nghị này.
    const other = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 20 });
    await changeStatus(tx, s, other.id, 'MATCHED', 'ZZTR-006');
    expect((await candidates()).map((c) => c.TransferNumber)).toEqual(['ZZTR-001']);
  }));

  it('AC-SUP-13.7: ứng viên khớp — đề nghị không có → 50404', async () => {
    const err = await withRollback(pool, (tx) =>
      exec(tx, 'usp_TransferRequest_ListMatchCandidates', { TransferRequestID: [sql.Int, 2_000_000_000] }).catch((e: unknown) => e),
    );
    expect(bad(err).number).toBe(50404);
  });

  // ---------------- usp_TransferRequest_ChangeStatus ----------------
  it('AC-SUP-13.7, AC-SUP-13.8: SENT → MATCHED kèm số TO (cắt khoảng trắng) và SENT → CANCELLED; nhật ký transfer-request.status cũ và mới (BR-53)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    const b = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 100 });
    expect((await changeStatus(tx, s, a.id, 'MATCHED', '  ZZTR-001 ')).recordset[0]).toEqual({ TransferRequestID: a.id });
    await changeStatus(tx, s, b.id, 'CANCELLED');
    const { rows } = await list(tx, { search: 'TR9903' });
    expect(rows.map((r) => [r.RequestCode, r.RequestStatus, r.MatchedTransferNumber])).toEqual([[a.code, 'MATCHED', 'ZZTR-001'], [b.code, 'CANCELLED', null]]);
    const [entry] = await auditOf(tx, 'transfer-request.status', a.id);
    expect(entry.Result).toBe('SUCCESS');
    expect(JSON.parse(entry.Detail)).toEqual({
      old: { requestStatus: 'SENT', matchedTransferNumber: null },
      new: { requestStatus: 'MATCHED', matchedTransferNumber: 'ZZTR-001' },
    });
    expect(await auditOf(tx, 'transfer-request.status', b.id)).toHaveLength(1);
  }));

  it.each([
    ['MATCHED không có số TO', 'MATCHED', null, 50400],
    ['MATCHED với số TO rỗng', 'MATCHED', '   ', 50400],
    ['số TO dùng cho CANCELLED', 'CANCELLED', 'ZZTR-001', 50400],
    ['trạng thái đích SENT', 'SENT', null, 50400],
    ['trạng thái đích lạ', 'DONE', null, 50400],
    ['không có trạng thái đích', null, null, 50400],
  ])('AC-SUP-13.8: đổi %s → %i, không đổi gì', async (_name, status, no, code) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
      return changeStatus(tx, s, a.id, status, no).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(code);
  });

  it('AC-SUP-13.8: đổi từ trạng thái cuối (MATCHED, EXPIRED, CANCELLED) → 409', async () => {
    for (const terminal of ['EXPIRED', 'CANCELLED']) {
      const err = await withRollback(pool, async (tx) => {
        const s = await seed(tx);
        const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
        await changeStatus(tx, s, a.id, terminal);
        return changeStatus(tx, s, a.id, 'CANCELLED').catch((e: unknown) => e);
      });
      expect(bad(err).number, terminal).toBe(50409);
    }
    const matched = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
      await changeStatus(tx, s, a.id, 'MATCHED', 'ZZTR-001');
      return changeStatus(tx, s, a.id, 'EXPIRED').catch((e: unknown) => e);
    });
    expect(bad(matched).number).toBe(50409);
  });

  it('AC-SUP-13.8 (BR-65): số TO đã gắn với đề nghị MATCHED khác → 409; đề nghị không có → 404', async () => {
    const taken = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
      const b = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 100 });
      await changeStatus(tx, s, a.id, 'MATCHED', 'ZZTR-001');
      return changeStatus(tx, s, b.id, 'MATCHED', 'ZZTR-001').catch((e: unknown) => e);
    });
    expect(bad(taken).number).toBe(50409);
    const missing = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return changeStatus(tx, s, 2_000_000_000, 'CANCELLED').catch((e: unknown) => e);
    });
    expect(bad(missing).number).toBe(50404);
  });

  it('AC-SUP-13.8: số TO của đề nghị CANCELLED không bị giữ — đề nghị khác khớp lại được số TO đó', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 600 });
    const b = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 100 });
    await changeStatus(tx, s, a.id, 'CANCELLED'); // CANCELLED không mang số TO
    await changeStatus(tx, s, b.id, 'MATCHED', 'ZZTR-001');
    expect((await list(tx, { id: b.id })).rows[0]).toMatchObject({ RequestStatus: 'MATCHED', MatchedTransferNumber: 'ZZTR-001' });
  }));

  // ---------------- Cấu hình TransferLeadDays ----------------
  const CONFIG_FIELDS = [
    'StandardMonthDays', 'CriticalDays', 'WarningDays', 'OverstockDays', 'OverstockDaysLowUsage', 'LowUsageKgPerMonth', 'MinActiveDays', 'ActualWindowDays',
    'PoLateMonths', 'PoAgeReference', 'DeliveryDays', 'BulkDeliveryKg', 'UnusedStockDays', 'ReorderCoverDays', 'UsageDeviationPct', 'StaleDataDays', 'TransitAlertDays',
  ] as const;
  const readConfig = async (tx: Transaction) => (await exec(tx, 'usp_Config_Get', { ForUpdate: [sql.Bit, false] })).recordset[0] as Row;
  async function updateConfig(tx: Transaction, s: Seed, current: Row, transferLeadDays?: number) {
    const req = new sql.Request(tx);
    for (const f of CONFIG_FIELDS) req.input(f, current[f] as never);
    if (transferLeadDays !== undefined) req.input('TransferLeadDays', sql.TinyInt, transferLeadDays);
    req.input('ActorUserID', sql.Int, s.user).input('ActorUsername', sql.NVarChar(50), 'zz_tr_user').input('IpAddress', sql.NVarChar(45), null);
    return req.execute('dbo.usp_Config_Update');
  }

  it('AC-SUP-13.11 (BR-64): usp_Config_Get trả TransferLeadDays ở CUỐI danh sách cột; usp_Config_Update đổi giá trị, ghi nhật ký cũ và mới; bỏ tham số thì giữ nguyên', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const before = await readConfig(tx);
    const columns = Object.keys(before);
    expect(columns[columns.length - 1]).toBe('TransferLeadDays'); // thêm ở cuối, không đổi thứ tự cột cũ
    expect(typeof before.TransferLeadDays).toBe('number');
    const old = Number(before.TransferLeadDays);
    const next = old === 5 ? 6 : 5;
    await updateConfig(tx, s, before, next);
    expect(Number((await readConfig(tx)).TransferLeadDays)).toBe(next);
    const audit = await run(tx, `SELECT TOP (1) Detail FROM dbo.sys_Audit_Log WHERE Action = N'config.update' AND UserID = ${s.user} ORDER BY AuditID DESC`);
    expect(JSON.parse(audit.recordset[0].Detail)).toEqual({ old: { transferLeadDays: old }, new: { transferLeadDays: next } });
    // Code cũ chưa truyền @TransferLeadDays: giá trị không đổi.
    await updateConfig(tx, s, await readConfig(tx));
    expect(Number((await readConfig(tx)).TransferLeadDays)).toBe(next);
    // Biên 0 và 30 hợp lệ.
    await updateConfig(tx, s, await readConfig(tx), 0);
    expect(Number((await readConfig(tx)).TransferLeadDays)).toBe(0);
    await updateConfig(tx, s, await readConfig(tx), 30);
    expect(Number((await readConfig(tx)).TransferLeadDays)).toBe(30);
  }));

  it('AC-SUP-13.11: TransferLeadDays ngoài 0 → 30 (31) → 50400', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return updateConfig(tx, s, await readConfig(tx), 31).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
  });

  // ---------------- Chuyển hàng: giữ chỗ và ngữ cảnh nhật ký (US-SUP-15, Q-120) ----------------
  // Hai kết nối chạy song song thật phải commit dữ liệu nên không làm ở đây (G8): các ca dưới chạy tuần tự, khóa được kiểm tĩnh ở transferRequestSqlContract.test.ts.

  it('AC-SUP-15.25: hai tham số cuối của SP là @ExpectedSentOutKg DECIMAL(18,0), @AuditContext NVARCHAR(400)', async () => {
    const r = await pool.request().query<{ name: string; type: string; precision: number; scale: number; max_length: number }>(
      `SELECT p.name, TYPE_NAME(p.user_type_id) AS type, p.precision, p.scale, p.max_length FROM sys.parameters p
       WHERE p.object_id = OBJECT_ID(N'dbo.usp_TransferRequest_Create') ORDER BY p.parameter_id`,
    );
    expect(r.recordset).toHaveLength(11);
    expect(r.recordset[8].name).toBe('@IpAddress');
    expect(r.recordset[9]).toMatchObject({ name: '@ExpectedSentOutKg', type: 'decimal', precision: 18, scale: 0 });
    expect(r.recordset[10]).toMatchObject({ name: '@AuditContext', type: 'nvarchar', max_length: 800 });
  });

  it('AC-SUP-15.25: gọi kiểu cũ không có hai tham số mới → tạo như trước, không kiểm giữ chỗ, Detail không có khóa context', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 300 });
    const b = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 200 });
    expect(b.code).toBe('TR990310-002');
    const [entry] = await auditOf(tx, 'transfer-request.create', b.id);
    expect(Object.keys(JSON.parse(entry.Detail))).toEqual(['old', 'new']);
  }));

  it('AC-SUP-15.12: tổng SENT đúng như đã kiểm → tạo được; chỉ tính SENT đi từ đúng cặp (bỏ CANCELLED, nhà máy cho khác, nguyên liệu khác)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const first = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 300, expectedSentOutKg: 0 });
    const cancelled = await create(tx, s, { from: s.f1, to: s.f3, m: s.m1, kg: 700, expectedSentOutKg: 300 });
    await changeStatus(tx, s, cancelled.id, 'CANCELLED');
    await create(tx, s, { from: s.f2, to: s.f1, m: s.m1, kg: 50 }); // nhà máy cho khác
    await create(tx, s, { from: s.f1, to: s.f2, m: s.m2, kg: 60 }); // nguyên liệu khác
    const next = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 3000, expectedSentOutKg: 300 });
    expect([first.code, next.code]).toEqual(['TR990310-001', 'TR990310-005']);
  }));

  it('AC-SUP-15.12: người thứ hai dùng tổng SENT cũ → 50409, không có đề nghị nào của lần gọi đó', async () => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 3000, expectedSentOutKg: 0 });
      return create(tx, s, { from: s.f1, to: s.f3, m: s.m1, kg: 3000, expectedSentOutKg: 0 }).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50409);
    const n = await pool.request().query<{ n: number }>(`SELECT COUNT(*) AS n FROM dbo.fact_Transfer_Request WHERE RequestCode LIKE N'TR9903%'`);
    expect(n.recordset[0].n).toBe(0);
  });

  it('AC-SUP-15.9: ngữ cảnh nhật ký ghi vào Detail cùng transaction, Detail là JSON hợp lệ, không quá 1000 ký tự (BR-53, BR-73)', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const context = { flow: 'MANUAL', direction: 'OUT', viewedFactoryId: s.f1, capKg: 4500, warningReserveKg: 1500, remainingKg: 1499, belowWarningConfirmed: true };
    const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 3001, expectedSentOutKg: 0, auditContext: JSON.stringify(context) });
    const [entry, ...rest] = await auditOf(tx, 'transfer-request.create', a.id);
    expect(rest).toHaveLength(0);
    expect(entry.Result).toBe('SUCCESS');
    expect(entry.Detail.length).toBeLessThanOrEqual(1000);
    const detail = JSON.parse(entry.Detail);
    expect(detail.old).toBeNull();
    expect(detail.new).toMatchObject({ requestCode: a.code, requestedQtyKg: 3001, requestStatus: 'SENT' });
    expect(detail.context).toEqual(context);
  }));

  it('AC-SUP-15.9: ngữ cảnh dài đúng 400 ký tự vẫn cho Detail là JSON hợp lệ, không bị cắt', () => withRollback(pool, async (tx) => {
    const s = await seed(tx);
    const shell = '{"note":""}';
    const a = await create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 10, auditContext: `{"note":"${'x'.repeat(400 - shell.length)}"}` });
    const [entry] = await auditOf(tx, 'transfer-request.create', a.id);
    expect(entry.Detail.length).toBeLessThanOrEqual(1000);
    expect(JSON.parse(entry.Detail).context.note).toHaveLength(400 - shell.length);
  }));

  it.each([
    ['không phải JSON', { auditContext: 'khong-phai-json' }],
    ['chuỗi rỗng', { auditContext: '' }],
    ['mảng JSON', { auditContext: '[1,2]' }],
    ['dài quá 400 ký tự nên bị cắt thành JSON hỏng', { auditContext: `{"note":"${'x'.repeat(500)}"}` }],
    ['tổng SENT âm', { expectedSentOutKg: -1 }],
  ])('AC-SUP-15.9: tham số mới sai (%s) → 50400, không ghi', async (_name, extra) => {
    const err = await withRollback(pool, async (tx) => {
      const s = await seed(tx);
      return create(tx, s, { from: s.f1, to: s.f2, m: s.m1, kg: 10, ...extra }).catch((e: unknown) => e);
    });
    expect(bad(err).number).toBe(50400);
  });
});
