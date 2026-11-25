// Hợp đồng của 3 SP usp_DeliveryPlan_* và kiểu dbo.DeliveryPlanChangeList, kiểm TĨNH (không cần CSDL): SP chưa chạy trên SQL Server khi viết, nên
// test này bắt lệch tên và kiểu tham số, cột trả về, và chốt các điều không thể kiểm bằng test:db vì SP ném lỗi thì rollback cả transaction bao ngoài:
// kiểm mốc chống ghi đè lưới 409 (Q-003 b) phải nằm TRƯỚC mọi lệnh ghi (không dòng nào được ghi — AC-SUP-06.3, AC-LOC-01.4). Hành vi thật ở
// tests/db/deliveryPlan.db.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { changeTable, SqlDeliveryPlanRepository, toPlanRow } from '../../src/modules/delivery-plan/repositories/sql-delivery-plan.repository.js';

const dir = path.resolve(__dirname, '../../../database/procedures');
const read = (file: string) => readFileSync(path.join(dir, file), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
const declaredParams = (text: string, name: string) => {
  const head = new RegExp(`CREATE\\s+OR\\s+ALTER\\s+PROCEDURE\\s+dbo\\.${name}([\\s\\S]*?)\\bAS\\b\\s*BEGIN`, 'i').exec(noComments(text))![1];
  return [...head.matchAll(/@(\w+)\s+([\w.]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
};

const getWeek = read('delivery-plan/usp_DeliveryPlan_GetWeek.sql');
const saveWeek = read('delivery-plan/usp_DeliveryPlan_SaveWeek.sql');
const poOptions = read('delivery-plan/usp_DeliveryPlan_PoOptions.sql');
const changeType = read('_types/DeliveryPlanChangeList.sql');

describe('khai báo tham số', () => {
  it('usp_DeliveryPlan_GetWeek', () => {
    expect(declaredParams(getWeek, 'usp_DeliveryPlan_GetWeek')).toEqual([
      ['WeekStart', 'DATE'], ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['SupplierID', 'INT'], ['Search', 'NVARCHAR'], ['OnlyUserID', 'INT'],
    ]);
  });

  it('usp_DeliveryPlan_SaveWeek', () => {
    expect(declaredParams(saveWeek, 'usp_DeliveryPlan_SaveWeek')).toEqual([
      ['WeekStart', 'DATE'], ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['OnlyUserID', 'INT'], ['LastUpdatedAt', 'DATETIME2'],
      ['Changes', 'DBO.DELIVERYPLANCHANGELIST'], ['ActorUserID', 'INT'], ['ActorUsername', 'NVARCHAR'], ['IpAddress', 'NVARCHAR'],
    ]);
    expect(noComments(saveWeek)).toMatch(/@Changes\s+dbo\.DeliveryPlanChangeList\s+READONLY/i);
  });

  it('usp_DeliveryPlan_PoOptions', () => {
    expect(declaredParams(poOptions, 'usp_DeliveryPlan_PoOptions')).toEqual([['FactoryID', 'INT'], ['MaterialID', 'INT']]);
  });

  it('kiểu DeliveryPlanChangeList: cột đúng thứ tự (test:db và repository dựng bảng theo thứ tự này)', () => {
    const body = noComments(changeType).split('AS TABLE')[1];
    expect([...body.matchAll(/^\s*(\w+)\s+([A-Z0-9]+)/gm)].map((m) => [m[1], m[2]])).toEqual([
      ['Seq', 'INT'], ['Op', 'CHAR'], ['PlanID', 'BIGINT'], ['PlanDate', 'DATE'], ['FactoryID', 'INT'], ['MaterialID', 'INT'],
      ['SupplierID', 'INT'], ['PONumber', 'NVARCHAR'], ['PlannedQtyKg', 'DECIMAL'], ['Note', 'NVARCHAR'],
    ]);
  });
});

describe('usp_DeliveryPlan_SaveWeek: chống ghi đè lưới và ghi một transaction (Q-003 b, AC-SUP-06.3)', () => {
  const code = noComments(saveWeek);
  const firstWrite = code.search(/\b(?:DELETE|UPDATE|INSERT\s+INTO\s+dbo\.fact_Delivery_Plan)\b/i);

  it('khóa dải UPDLOCK, HOLDLOCK trên fact_Delivery_Plan trong transaction trước khi so mốc', () => {
    expect(code).toMatch(/BEGIN\s+TRANSACTION/i);
    expect(code).toMatch(/FROM\s+dbo\.fact_Delivery_Plan\s+p\s+WITH\s*\(\s*UPDLOCK\s*,\s*HOLDLOCK\s*\)/i);
    expect(code.search(/UPDLOCK/i)).toBeGreaterThan(code.search(/BEGIN\s+TRANSACTION/i));
  });

  it('so MAX(UpdatedAt) với @LastUpdatedAt và THROW 50409 trước lệnh ghi đầu tiên (không dòng nào được ghi)', () => {
    const check = code.search(/ISNULL\(\s*@Current[\s\S]*?THROW\s+50409/i);
    expect(check).toBeGreaterThan(0);
    expect(firstWrite).toBeGreaterThan(check);
    expect(code).toMatch(/MAX\(\s*UpdatedAt\s*\)\s+FROM\s+#Scope/i);
    expect(code).toMatch(/Lưới đã được người khác lưu, tải lại/);
  });

  it('mọi kiểm dữ liệu (50400, 50403, 50409 dòng không còn) đứng trước lệnh ghi đầu tiên', () => {
    for (const m of code.matchAll(/THROW\s+(50400|50403|50409)/gi)) {
      if ((m.index ?? 0) > firstWrite) {
        // Chỉ CATCH được phép THROW sau khi ghi (đổi 2601, 2627 thành 50409)
        expect(code.slice(code.search(/BEGIN\s+CATCH/i)).includes(m[0])).toBe(true);
      }
    }
    expect(code).toMatch(/NOT EXISTS \(SELECT 1 FROM #Scope s WHERE s\.PlanID = c\.PlanID\)/i);
  });

  it('trùng khóa UX_Plan_Key (2601, 2627) đổi thành 50409 trong CATCH, sau ROLLBACK', () => {
    const c = code.slice(code.search(/BEGIN\s+CATCH/i));
    expect(c).toMatch(/ROLLBACK\s+TRANSACTION[\s\S]*ERROR_NUMBER\(\)\s+IN\s*\(\s*2601\s*,\s*2627\s*\)[\s\S]*THROW\s+50409[\s\S]*THROW\s*;/i);
  });

  it('nhật ký delivery-plan.save là bản tóm tắt BR-53 (changedCells, oldTotalKg, newTotalKg), Detail 1000 ký tự, cùng transaction, chỉ khi có thay đổi', () => {
    expect(code).toMatch(/N'delivery-plan\.save'/);
    expect(code).toMatch(/changedCells[\s\S]*oldTotalKg[\s\S]*newTotalKg/);
    expect(code).toMatch(/@Detail\s+NVARCHAR\(1000\)/i);
    expect(code).toMatch(/IF\s+@Changed\s*>\s*0/i);
    expect(code.search(/usp_Audit_Write/i)).toBeLessThan(code.search(/COMMIT\s+TRANSACTION/i));
  });

  it('người tạo dòng là @ActorUserID; UpdatedAt kỹ thuật dùng SYSUTCDATETIME(); không GETDATE() (G9)', () => {
    expect(code).toMatch(/c\.Note,\s*@ActorUserID/i);
    expect(code).toMatch(/UpdatedAt\s*=\s*SYSUTCDATETIME\(\)/i);
    expect(code).not.toMatch(/GETDATE/i);
  });

  it('SP trả dữ liệu thô cho cảnh báo BR-26d: tổng sau ngày chốt và còn lại, không tự so sánh (G3)', () => {
    expect(code).toMatch(/PlannedAfterKg/);
    expect(code).toMatch(/RemainingKg/);
    expect(code).not.toMatch(/PlannedAfterKg\s*>\s*RemainingKg|RemainingKg\s*<\s*PlannedAfterKg/i);
  });
});

describe('usp_DeliveryPlan_GetWeek', () => {
  const code = noComments(getWeek);

  it('trả ba tập theo thứ tự: mốc LastUpdatedAt, dòng kế hoạch, phiếu nhận', () => {
    const selects = [...code.matchAll(/\bSELECT\b[\s\S]*?\bFROM\b/gi)].map((m) => m[0]);
    expect(selects[0]).toMatch(/MAX\(p\.UpdatedAt\)\s+AS\s+LastUpdatedAt/i);
    expect(code).toMatch(/INTO\s+#Rows/i);
    expect(code).toMatch(/FROM\s+dbo\.fact_PO_Receipt\s+r/i);
  });

  it('mốc LastUpdatedAt theo phạm vi LƯU: không kể lọc NCC và tìm (để lọc hiển thị không làm lệch mốc)', () => {
    const tokenQuery = /MAX\(p\.UpdatedAt\)\s+AS\s+LastUpdatedAt([\s\S]*?);/i.exec(code)![1];
    expect(tokenQuery).toMatch(/@FactoryID/);
    expect(tokenQuery).toMatch(/@MaterialID/);
    expect(tokenQuery).toMatch(/@OnlyUserID/);
    expect(tokenQuery).not.toMatch(/@SupplierID|@Text|@Search/);
  });

  it('chỉ đọc: không INSERT / UPDATE / DELETE vào bảng thật', () => {
    expect(code).not.toMatch(/\b(?:UPDATE|DELETE)\s/i);
    expect(code).not.toMatch(/INSERT\s+INTO\s+dbo\./i);
  });
});

describe('usp_DeliveryPlan_PoOptions', () => {
  it('chỉ đọc bản PO Pending mới nhất, PO còn lại > 0, xếp FIFO theo ngày tạo', () => {
    const code = noComments(poOptions);
    expect(code).toMatch(/MAX\(SnapshotDate\)/i);
    expect(code).toMatch(/RemainingQtyKg\s*>\s*0/i);
    expect(code).toMatch(/ORDER BY[\s\S]*MIN\(pp\.DeliveryDate\)/i);
    expect(code).not.toMatch(/\b(?:UPDATE|DELETE)\s/i);
  });
});

// ----- Repository gọi đúng SP: tên, thứ tự tham số, kiểu, TVP, mốc (không cần CSDL) -----

type Call = { procedure: string; params: ProcParams };
function recorder(sets: Record<string, unknown>[][] = []) {
  const calls: Call[] = [];
  const fake = {
    async queryMulti(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return sets;
    },
    async query(procedure: string, params: ProcParams) {
      calls.push({ procedure, params });
      return sets[0] ?? [];
    },
  } as unknown as ProcedureService;
  return { calls, repo: new SqlDeliveryPlanRepository(fake) };
}

describe('repository khớp usp_DeliveryPlan_GetWeek (AC-LOC-01.5)', () => {
  it('truyền đúng tên, thứ tự tham số; đọc 3 tập; mốc đổi sang ISO UTC', async () => {
    const declared = declaredParams(getWeek, 'usp_DeliveryPlan_GetWeek');
    const token = new Date('2026-10-27T07:44:12.000Z');
    const { calls, repo } = recorder([
      [{ LastUpdatedAt: token }],
      [{ PlanID: 5n, PlanDate: '2026-11-02', FactoryID: 4, FactoryCode: 'HG', MaterialID: 401, MaterialCode: 'M1', MaterialName: 'NL', SupplierID: 7, SupplierCode: 'S7', SupplierName: 'NCC', PONumber: null, Note: null, PlannedQtyKg: '1500' }],
      [{ FactoryID: 4, MaterialID: 401, SupplierID: 7, PONumber: 'PO-A', PAGNumber: null, InventoryDate: '2026-11-03', ReceivedQtyKg: '900' }],
    ]);
    const data = await repo.getWeek({ weekStart: '2026-11-02', factoryId: 4, search: 'xe', onlyUserId: 9 });
    expect(calls[0].procedure).toBe('usp_DeliveryPlan_GetWeek');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params).toMatchObject({ WeekStart: { value: '2026-11-02' }, FactoryID: { value: 4 }, MaterialID: { value: null }, SupplierID: { value: null }, Search: { value: 'xe' }, OnlyUserID: { value: 9 } });
    expect(data.lastUpdatedAt).toBe('2026-10-27T07:44:12.000Z');
    expect(data.rows[0]).toMatchObject({ planId: 5, planDate: '2026-11-02', factoryId: 4, supplierId: 7, poNumber: null, plannedKg: 1500 });
    expect(data.receipts[0]).toEqual({ factoryId: 4, materialId: 401, supplierId: 7, poNumber: 'PO-A', pagNumber: null, inventoryDate: '2026-11-03', receivedKg: 900 });
  });

  it('tuần chưa có dòng nào → mốc null', async () => {
    const { repo } = recorder([[{ LastUpdatedAt: null }], [], []]);
    expect((await repo.getWeek({ weekStart: '2026-11-02', onlyUserId: null })).lastUpdatedAt).toBeNull();
  });

  it('toPlanRow đổi DECIMAL kg và PlanID BIGINT sang số', () => {
    expect(toPlanRow({ PlanID: '12', PlanDate: '2026-11-02', FactoryID: 1, FactoryCode: 'A', MaterialID: 2, MaterialCode: 'B', MaterialName: 'C', SupplierID: 3, SupplierCode: 'D', SupplierName: 'E', PONumber: 'P', Note: 'n', PlannedQtyKg: '2500' }).planId).toBe(12);
  });
});

describe('repository khớp usp_DeliveryPlan_SaveWeek (AC-SUP-06.1, AC-SUP-06.3)', () => {
  it('truyền đúng tên, thứ tự, kiểu tham số; mốc là DATETIME2(0) gửi lại đúng thời điểm đã nhận (Q-003 b)', async () => {
    const declared = declaredParams(saveWeek, 'usp_DeliveryPlan_SaveWeek');
    const { calls, repo } = recorder([[{ LastUpdatedAt: new Date('2026-10-27T08:00:01.000Z'), ChangedCells: 3 }], [
      { FactoryID: 4, FactoryCode: 'HG', MaterialID: 401, MaterialCode: 'M1', PONumber: 'PO-A', SnapshotDate: '2026-10-26', PlannedAfterKg: '3500', RemainingKg: '3000' },
    ]]);
    const saved = await repo.saveWeek({
      weekStart: '2026-11-02',
      factoryId: 4,
      onlyUserId: 9,
      lastUpdatedAt: '2026-10-27T07:44:12.000Z',
      changes: [{ op: 'D', planId: 8 }],
      actor: { userId: 3, username: 'plan', ipAddress: '10.0.0.5' },
    });
    expect(calls[0].procedure).toBe('usp_DeliveryPlan_SaveWeek');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    const p = calls[0].params;
    expect(p.WeekStart.type).toBe(sql.Date);
    expect(p.Changes.type).toBe(sql.TVP);
    expect(p.LastUpdatedAt.value).toEqual(new Date('2026-10-27T07:44:12.000Z'));
    expect(p.LastUpdatedAt.type).toEqual(sql.DateTime2(0)); // cùng độ phân giải 1 giây với cột UpdatedAt và tham số của SP
    expect(p).toMatchObject({ FactoryID: { value: 4 }, MaterialID: { value: null }, OnlyUserID: { value: 9 }, ActorUserID: { value: 3 }, ActorUsername: { value: 'plan' }, IpAddress: { value: '10.0.0.5' } });
    expect(saved).toEqual({
      lastUpdatedAt: '2026-10-27T08:00:01.000Z',
      changedCells: 3,
      poTotals: [{ factoryId: 4, factoryCode: 'HG', materialId: 401, materialCode: 'M1', poNumber: 'PO-A', snapshotDate: '2026-10-26', plannedAfterKg: 3500, remainingKg: 3000 }],
    });
  });

  it('chưa có mốc (tuần trống lúc tải) → gửi NULL', async () => {
    const { calls, repo } = recorder([[{ LastUpdatedAt: null, ChangedCells: 0 }], []]);
    await repo.saveWeek({ weekStart: '2026-11-02', onlyUserId: null, lastUpdatedAt: null, changes: [], actor: { userId: 3, username: 'plan', ipAddress: null } });
    expect(calls[0].params.LastUpdatedAt.value).toBeNull();
    expect(calls[0].params.IpAddress.value).toBeNull();
  });

  it('TVP dbo.DeliveryPlanChangeList: cột đúng thứ tự với CREATE TYPE; D, U, I điền đúng cột, Seq từ 1', () => {
    const table = changeTable([
      { op: 'D', planId: 8 },
      { op: 'U', planId: 9, plannedKg: 2500, note: 'đợt 2' },
      { op: 'I', row: { planDate: '2026-11-03', factoryId: 4, materialId: 401, supplierId: 7, poNumber: 'PO-A', note: null, plannedKg: 1500 } },
    ]);
    expect([table.schema, table.name]).toEqual(['dbo', 'DeliveryPlanChangeList']);
    expect(table.columns.map((c) => c.name)).toEqual(['Seq', 'Op', 'PlanID', 'PlanDate', 'FactoryID', 'MaterialID', 'SupplierID', 'PONumber', 'PlannedQtyKg', 'Note']);
    expect(table.rows).toEqual([
      [1, 'D', 8, null, null, null, null, null, null, null],
      [2, 'U', 9, null, null, null, null, null, 2500, 'đợt 2'],
      [3, 'I', null, '2026-11-03', 4, 401, 7, 'PO-A', 1500, null],
    ]);
  });
});

describe('repository khớp usp_DeliveryPlan_PoOptions', () => {
  it('truyền đúng tham số; đổi cột sang trường của ports', async () => {
    const { calls, repo } = recorder([[{ PONumber: 'PO-A', DocType: null, SupplierID: 7, SupplierCode: 'S7', SupplierName: 'NCC', SupplierShortName: 'N1', RemainingQtyKg: '3000', CreatedDate: '2026-09-15' }]]);
    const options = await repo.poOptions(4, 401);
    expect(calls[0].procedure).toBe('usp_DeliveryPlan_PoOptions');
    expect(Object.keys(calls[0].params)).toEqual(declaredParams(poOptions, 'usp_DeliveryPlan_PoOptions').map((d) => d[0]));
    expect(options).toEqual([{ poNumber: 'PO-A', docType: null, supplierId: 7, supplierCode: 'S7', supplierName: 'NCC', supplierShortName: 'N1', remainingKg: 3000, createdDate: '2026-09-15' }]);
  });
});
