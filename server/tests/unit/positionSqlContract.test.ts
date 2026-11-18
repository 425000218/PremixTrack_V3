// Hợp đồng giữa repository vị thế và SQL của F04a, kiểm TĨNH (không cần CSDL): vì SP chưa chạy trên SQL Server khi viết,
// test này bắt lệch tên SP, tên tham số, thứ tự và tên cột của 15 tập kết quả giữa repository và file .sql.
// (Hành vi thật của SP kiểm ở tests/db/position.db.test.ts.) Kèm test ghép tập kết quả → snapshot (hàm thuần toSnapshot).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcParams, ProcedureService } from '../../src/database/procedure.service.js';
import { SqlPositionRepository, sqlDate, toSnapshot } from '../../src/modules/position/repositories/sql-position.repository.js';

const dir = path.resolve(__dirname, '../../../database/procedures/position');
const read = (name: string) => readFileSync(path.join(dir, `${name}.sql`), 'utf8');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');

/** Đoạn mã của từng tập kết quả: cắt theo chú thích "-- <số>. <Tên>" trong thân SP. */
function resultSetSections(sqlText: string): Record<string, string> {
  const parts = sqlText.split(/^\s*-- (\d+)\. (\w+)\s*$/m);
  const out: Record<string, string> = {};
  for (let i = 1; i < parts.length; i += 3) out[`${parts[i]}.${parts[i + 1]}`] = noComments(parts[i + 2]);
  return out;
}

/** Cột mà repository đọc ở từng tập (theo thứ tự tập kết quả của SP). */
const COLUMNS_READ: Record<string, string[]> = {
  '1.Config': ['StandardMonthDays', 'CriticalDays', 'WarningDays', 'OverstockDays', 'OverstockDaysLowUsage', 'LowUsageKgPerMonth', 'MinActiveDays', 'ActualWindowDays', 'PoLateMonths', 'PoAgeReference', 'DeliveryDays', 'BulkDeliveryKg', 'UnusedStockDays', 'ReorderCoverDays', 'UsageDeviationPct'],
  '2.Pairs': ['FactoryID', 'FactoryCode', 'FactoryName', 'MaterialID', 'MaterialCode', 'MaterialName', 'Category', 'MaterialGroup', 'BagKg', 'SohQtyKg', 'HasThreshold', 'OverrideWarningDays', 'OverrideOverstockDays', 'SafetyDays'],
  '3.Movement': ['FactoryID', 'MaterialID', 'SnapshotDate', 'WipIssueQtyKg'],
  '4.DemandOverride': ['OverrideID', 'FactoryID', 'MaterialID', 'PeriodMonth', 'EffectiveDate', 'DemandQtyKg', 'Reason', 'CreatedByName', 'CreatedAt'],
  '5.Blocks': ['BlockID', 'FactoryID', 'MaterialID', 'BlockedQtyKg', 'Reason', 'StartDate', 'EndDate'],
  '6.Transit': ['TransferNumber', 'FactoryID', 'MaterialID', 'FromFactoryCode', 'TransferStatus', 'ShippedDate', 'ShippedQtyKg'],
  '7.PoLines': ['FactoryID', 'MaterialID', 'PONumber', 'RemainingQtyKg', 'CreatedDate', 'LineStatus', 'SupplierID', 'SupplierCode', 'SupplierName'],
  '8.ReceiptsAfter': ['ReceiptNumber', 'PONumber', 'FactoryID', 'MaterialID', 'InventoryDate', 'ReceivedQtyKg'],
  '9.PoBatch': ['PoBatchCount'],
  '10.DeliveryPlans': ['FactoryID', 'MaterialID', 'PlanDate', 'PONumber', 'SupplierID', 'PlannedQtyKg'],
  '11.LastSupplier': ['FactoryID', 'MaterialID', 'SupplierID', 'SupplierCode', 'SupplierName', 'LeadTimeDays'],
  '12.MovementCoverage': ['MovementFirstDate'],
  '13.ForecastVersions': ['FactoryID', 'VersionDate'],
  '14.ForecastRows': ['FactoryID', 'MaterialID', 'VersionDate', 'ForecastQtyKg'],
  '15.ForecastSelections': ['SelectionID', 'FactoryID', 'VersionDate', 'EffectiveDate'],
  // F09 (BR-62, TASK-TR-DB): THÊM Ở CUỐI; repository hiện chưa đọc, task TR-API đọc để trừ vào gợi ý mua.
  '16.TransferInbound': ['FactoryID', 'MaterialID', 'SentQtyKg'],
  // F09 (BR-69, TASK-tao-to T2): THÊM Ở CUỐI; repository đọc ở bước T3.
  '17.PlannedTransfers': ['TransferNumber', 'FromFactoryID', 'ToFactoryID', 'MaterialID', 'TransferQtyKg', 'PlannedShipDate'],
};

describe('usp_Position_LoadSnapshot khớp repository (AC-POS-01.1, đặc tả E.2)', () => {
  const text = read('usp_Position_LoadSnapshot');
  const sections = resultSetSections(text);

  it('có đúng 17 tập kết quả theo thứ tự repository đọc (15 tập đầu giữ nguyên, tập 16 và 17 thêm ở F09)', () => {
    expect(Object.keys(sections)).toEqual(Object.keys(COLUMNS_READ));
  });

  it.each(Object.entries(COLUMNS_READ))('tập %s trả đủ các cột mà repository đọc', (key, columns) => {
    for (const column of columns) expect(sections[key], `${key}: thiếu cột ${column}`).toMatch(new RegExp(`\\b${column}\\b`));
  });

  it('khai báo tham số đúng như repository truyền, mỗi ngày chốt là DATE', async () => {
    const head = /CREATE\s+OR\s+ALTER\s+PROCEDURE\s+dbo\.usp_Position_LoadSnapshot([\s\S]*?)\bAS\b\s*BEGIN/i.exec(noComments(text))![1];
    const declared = [...head.matchAll(/@(\w+)\s+([\w]+)/g)].map((m) => [m[1], m[2].toUpperCase()]);
    expect(declared).toEqual([['SnapshotDate', 'DATE'], ['FactoryID', 'INT'], ['MaterialID', 'INT'], ['OnlyUserID', 'INT']]);

    const calls: { procedure: string; params: ProcParams }[] = [];
    const fake = {
      async queryMulti(procedure: string, params: ProcParams) {
        calls.push({ procedure, params });
        return [];
      },
    } as unknown as ProcedureService;
    await new SqlPositionRepository(fake).loadSnapshot('2026-10-05', { factoryId: 4, onlyUserId: 9 }).catch(() => undefined);
    expect(calls[0].procedure).toBe('usp_Position_LoadSnapshot');
    expect(Object.keys(calls[0].params)).toEqual(declared.map((d) => d[0]));
    expect(calls[0].params.SnapshotDate.type).toBe(sql.Date);
    expect(calls[0].params.MaterialID.value).toBeNull();
    expect(calls[0].params.OnlyUserID.value).toBe(9);
  });

  it('AC-SUP-13.5 (BR-62): tập 16 chỉ cộng đề nghị điều chuyển SENT ĐẾN từng cặp trong phạm vi, không trừ vào gợi ý (G3)', () => {
    const s16 = sections['16.TransferInbound'];
    expect(s16).toMatch(/FROM #Pairs p/);
    expect(s16).toMatch(/fact_Transfer_Request r ON r\.ToFactoryID = p\.FactoryID AND r\.MaterialID = p\.MaterialID/);
    expect(s16).toMatch(/r\.RequestStatus = N'SENT'/);
    expect(s16).toMatch(/SUM\(r\.RequestedQtyKg\) AS SentQtyKg/);
    expect(s16).toMatch(/GROUP BY r\.ToFactoryID, r\.MaterialID/);
    expect(s16).not.toMatch(/baseKg|@SuggestedKg|-\s*r\.RequestedQtyKg/i);
  });

  it('AC-POS-01.20 (dọn FC-DROP-OLD-COLS): tập 2 KHÔNG còn hai cột cũ ForecastQtyKg, ForecastVersionDate và SP không còn OUTER APPLY chọn version; dự báo chọn bằng domain từ tập 13 → 15', () => {
    expect(sections['2.Pairs']).not.toMatch(/ForecastQtyKg|ForecastVersionDate/);
    expect(noComments(text)).not.toMatch(/OUTER\s+APPLY/i);
    expect(noComments(text)).not.toMatch(/TOP\s*\(\s*1\s*\)\s+d\.ForecastQtyKg/i);
    expect(Object.keys(sections)).toHaveLength(17); // 15 tập đầu giữ nguyên thứ tự; tập 16, 17 thêm ở F09
    expect(sections['13.ForecastVersions']).toMatch(/VersionDate\s*<=\s*@SnapshotDate/);
    expect(sections['14.ForecastRows']).toMatch(/VersionDate\s*<=\s*@SnapshotDate/);
    expect(sections['15.ForecastSelections']).toMatch(/EffectiveDate\s*<=\s*@SnapshotDate/);
  });

  it('SP chỉ đọc: không INSERT/UPDATE/DELETE/MERGE vào bảng thật và không tính công thức (G3)', () => {
    const code = noComments(text);
    expect(code).not.toMatch(/\b(UPDATE|DELETE|MERGE|TRUNCATE)\b/i);
    expect(code).not.toMatch(/\bINSERT\b/i);
    expect(code).not.toMatch(/\/\s*(28|30)\b|\*\s*(28|30)\b/);
    expect(code).not.toMatch(/\bISNULL\s*\(\s*\w*\.?LeadTimeDays/i);
    expect(code).toMatch(/BEGIN TRY[\s\S]*BEGIN CATCH[\s\S]*THROW;/i);
  });
});

describe('usp_Position_ListSnapshotDates khớp repository', () => {
  it('không tham số, trả cột SnapshotDate, mới nhất trước', async () => {
    const code = noComments(read('usp_Position_ListSnapshotDates'));
    expect(code).toMatch(/PROCEDURE\s+dbo\.usp_Position_ListSnapshotDates\s+AS/i);
    expect(code).toMatch(/SELECT DISTINCT SnapshotDate[\s\S]*ORDER BY SnapshotDate DESC/i);
    const fake = { async query() { return [{ SnapshotDate: new Date('2026-10-05T00:00:00Z') }, { SnapshotDate: '2026-10-04' }]; } } as unknown as ProcedureService;
    expect(await new SqlPositionRepository(fake).listSnapshotDates()).toEqual(['2026-10-05', '2026-10-04']);
  });
});

describe('toSnapshot: ghép 17 tập kết quả theo cặp (nhà máy, NL)', () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  const sets = [
    [{ StandardMonthDays: 28, CriticalDays: '7.0', WarningDays: 15, OverstockDays: 75, OverstockDaysLowUsage: 90, LowUsageKgPerMonth: 1000, MinActiveDays: 3, ActualWindowDays: 14, PoLateMonths: 3, PoAgeReference: 'SNAPSHOT', DeliveryDays: 7, BulkDeliveryKg: 30000, UnusedStockDays: 60, ReorderCoverDays: '20.0', UsageDeviationPct: '30.0' }],
    [
      { FactoryID: 1, FactoryCode: 'DN', FactoryName: 'Đồng Nai', MaterialID: 10, MaterialCode: 'A1', MaterialName: 'Vitamin A', Category: 'Vitamin', MaterialGroup: 'Premix', BagKg: 25, SohQtyKg: 1000, HasThreshold: 1, OverrideWarningDays: 20, OverrideOverstockDays: null, SafetyDays: null },
      { FactoryID: 1, FactoryCode: 'DN', FactoryName: null, MaterialID: 11, MaterialCode: 'A2', MaterialName: 'Khoáng B', Category: 'Khoáng', MaterialGroup: 'Ngoài premix', BagKg: null, SohQtyKg: null, HasThreshold: 0, OverrideWarningDays: null, OverrideOverstockDays: null, SafetyDays: null },
    ],
    [{ FactoryID: 1, MaterialID: 10, SnapshotDate: d('2026-10-05'), WipIssueQtyKg: '300' }],
    [{ OverrideID: '5', FactoryID: 1, MaterialID: 10, PeriodMonth: d('2026-10-01'), EffectiveDate: d('2026-10-02'), DemandQtyKg: 3500, Reason: 'Tăng đơn', CreatedByName: 'plan', CreatedAt: new Date('2026-10-02T03:00:00Z') }],
    [{ BlockID: 3, FactoryID: 1, MaterialID: 10, BlockedQtyKg: 100, Reason: null, StartDate: d('2026-10-01'), EndDate: null }],
    [{ TransferNumber: 'TO-1', FactoryID: 1, MaterialID: 10, FromFactoryCode: 'BD', TransferStatus: 'Shipped', ShippedDate: d('2026-10-03'), ShippedQtyKg: 200 }],
    [{ FactoryID: 1, MaterialID: 10, PONumber: 'PO-1', RemainingQtyKg: 400, CreatedDate: d('2026-09-01'), LineStatus: 'Open Order', SupplierID: 7, SupplierCode: 'S7', SupplierName: 'NCC 7' }],
    [{ ReceiptNumber: 'R-1', PONumber: 'PO-1', FactoryID: 1, MaterialID: 10, InventoryDate: d('2026-10-06'), ReceivedQtyKg: 50 }],
    [{ PoBatchCount: 1 }],
    [{ FactoryID: 1, MaterialID: 10, PlanDate: d('2026-10-08'), PONumber: null, SupplierID: 7, PlannedQtyKg: 100 }],
    [{ FactoryID: 1, MaterialID: 10, SupplierID: 7, SupplierCode: 'S7', SupplierName: 'NCC 7', LeadTimeDays: null }],
    [{ MovementFirstDate: d('2026-08-10') }],
    [{ FactoryID: 1, VersionDate: d('2026-09-24') }, { FactoryID: 1, VersionDate: d('2026-10-01') }],
    [
      { FactoryID: 1, MaterialID: 10, VersionDate: d('2026-09-24'), ForecastQtyKg: 2000 },
      { FactoryID: 1, MaterialID: 10, VersionDate: d('2026-10-01'), ForecastQtyKg: 2800 },
      { FactoryID: 1, MaterialID: 11, VersionDate: d('2026-09-24'), ForecastQtyKg: 500 },
    ],
    [],
  ];
  const C = '2026-10-05';

  it('mỗi cặp nhận đúng dòng của mình; ngày thành YYYY-MM-DD; số thành number; NULL giữ NULL', () => {
    const snap = toSnapshot(sets, C);
    expect(snap.config).toMatchObject({ criticalDays: 7, standardMonthDays: 28, poAgeReference: 'SNAPSHOT' });
    expect(snap.poPendingLoaded).toBe(true);
    const [a, b] = snap.pairs;
    expect(a).toMatchObject({ materialCode: 'A1', sohKg: 1000, forecastMonthKg: 2800, forecastVersionDate: '2026-10-01', forecastSource: 'DEFAULT', override: { warningDays: 20, overstockDays: null } });
    expect(a.wipIssueHistory).toEqual([{ snapshotDate: '2026-10-05', wipIssueMtdKg: 300 }]);
    expect(a.demandOverrides[0]).toMatchObject({ overrideId: 5, periodMonth: '2026-10-01', effectiveDate: '2026-10-02', demandKg: 3500, createdBy: 'plan', createdAt: '2026-10-02T03:00:00.000Z' });
    expect(a.blocks).toEqual([{ blockId: 3, blockedKg: 100, reason: null, startDate: '2026-10-01', endDate: null }]);
    expect(a.transit[0]).toMatchObject({ transferNumber: 'TO-1', shippedDate: '2026-10-03', shippedKg: 200 });
    expect(a.purchaseOrders[0]).toMatchObject({ poNumber: 'PO-1', remainingKg: 400, createdDate: '2026-09-01', supplierCode: 'S7' });
    expect(a.receiptsAfter[0]).toMatchObject({ inventoryDate: '2026-10-06', receivedKg: 50 });
    expect(a.deliveryPlans).toEqual([{ planDate: '2026-10-08', poNumber: null, supplierId: 7, plannedKg: 100 }]);
    expect(a.lastSupplier).toMatchObject({ supplierCode: 'S7', leadTimeDays: null });
    // Cặp thứ hai không có dòng thô nào.
    expect(b).toMatchObject({ sohKg: null, forecastMonthKg: null, forecastVersionDate: null, forecastSource: null, override: null, factoryName: null, bagKg: null });
    expect([b.wipIssueHistory, b.demandOverrides, b.blocks, b.transit, b.purchaseOrders, b.receiptsAfter, b.deliveryPlans].every((x) => x.length === 0)).toBe(true);
    expect(b.lastSupplier).toBeNull();
  });

  it('AC-SUP-13.5 (BR-62): tập 16 → transferInboundKg của đúng cặp (số thành number); cặp không có dòng → 0; thiếu tập 16 → 0', () => {
    const withInbound = [...sets, [{ FactoryID: 1, MaterialID: 10, SentQtyKg: '600' }]];
    const [a, b] = toSnapshot(withInbound, C).pairs;
    expect(a.transferInboundKg).toBe(600);
    expect(b.transferInboundKg).toBe(0);
    expect(toSnapshot(sets, C).pairs.map((x) => x.transferInboundKg)).toEqual([0, 0]);
  });

  it('PoBatchCount = 0 → chưa nạp PO Pending; thiếu dòng cấu hình → lỗi', () => {
    const noPo = [...sets.slice(0, 8), [{ PoBatchCount: 0 }], ...sets.slice(9)];
    expect(toSnapshot(noPo, C).poPendingLoaded).toBe(false);
    expect(() => toSnapshot([[], ...sets.slice(1)], C)).toThrow('cfg_System');
  });

  it('AC-POS-01.20: dự báo của cặp do domain chọn từ 3 tập thô; NL vắng ở version mới nhất của nhà máy thì không có dự báo (BR-55)', () => {
    const [a, b] = toSnapshot(sets, C).pairs;
    expect([a.forecastMonthKg, a.forecastVersionDate, a.forecastSource]).toEqual([2800, '2026-10-01', 'DEFAULT']);
    expect([b.forecastMonthKg, b.forecastVersionDate, b.forecastSource]).toEqual([null, null, null]); // có số ở 24/09 nhưng vắng ở 01/10: không lấy bản cũ
  });

  it('AC-SUP-11.2: dòng chọn file chốt (tập 15) có hiệu lực thì cặp dùng đúng version đã chọn, nguồn SELECTED; ngày hiệu lực sau C thì bỏ qua', () => {
    const withSelection = (effective: string) => [...sets.slice(0, 14), [{ SelectionID: 4, FactoryID: 1, VersionDate: d('2026-09-24'), EffectiveDate: d(effective) }]];
    const [a, b] = toSnapshot(withSelection('2026-10-02'), C).pairs;
    expect([a.forecastMonthKg, a.forecastVersionDate, a.forecastSource]).toEqual([2000, '2026-09-24', 'SELECTED']);
    expect([b.forecastMonthKg, b.forecastSource]).toEqual([500, 'SELECTED']);
    expect(toSnapshot(withSelection('2026-10-06'), C).pairs[0].forecastSource).toBe('DEFAULT');
  });

  it('sqlDate chấp nhận Date (nửa đêm UTC) và chuỗi', () => {
    expect(sqlDate(new Date('2026-10-05T00:00:00Z'))).toBe('2026-10-05');
    expect(sqlDate('2026-10-05T00:00:00.000Z')).toBe('2026-10-05');
    expect(sqlDate(null)).toBeNull();
  });
});
