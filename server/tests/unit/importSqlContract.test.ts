// Hợp đồng giữa code ứng dụng và SQL của F03b, kiểm TĨNH (không cần CSDL): vì chưa được chạy SP lên SQL Server,
// test này bắt các lỗi lệch tên SP, tên và thứ tự tham số, tên và thứ tự cột TVP giữa repository và file .sql.
// (Hành vi thật của SP — xóa rồi chèn, cập nhật TO, hoàn tác — kiểm ở tests/db/importDailySet.db.test.ts.)
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sql from 'mssql';
import { describe, expect, it } from 'vitest';
import type { ProcedureExecutor, ProcParams } from '../../src/database/procedure.service.js';
import { importTvps, SqlImportTransaction } from '../../src/modules/import/repositories/sql-import-unit-of-work.js';

const proceduresDir = path.resolve(__dirname, '../../../database/procedures');

function readSql(file: string): string {
  return readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
}

function findFile(name: string, dir = proceduresDir): string | null {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(name, full);
      if (hit) return hit;
    } else if (entry.name === `${name}.sql`) return full;
  }
  return null;
}

/** Tham số khai báo của SP: tên (bỏ @), kiểu, có giá trị mặc định không. */
function declaredParams(procedure: string): { name: string; type: string; hasDefault: boolean }[] {
  const text = readSql(findFile(procedure)!);
  const head = /CREATE\s+OR\s+ALTER\s+PROCEDURE\s+dbo\.\w+([\s\S]*?)\bAS\b\s*BEGIN/i.exec(text);
  if (!head) return [];
  return head[1]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('@'))
    .map((l) => {
      const m = /^@(\w+)\s+([\w.]+(?:\([^)]*\))?)(?:\s+READONLY)?(\s*=)?/i.exec(l.replace(/\s+/g, ' '))!;
      return { name: m[1], type: m[2], hasDefault: Boolean(m[3]) };
    });
}

/** Cột của CREATE TYPE ... AS TABLE, theo thứ tự khai báo. */
function typeColumns(typeName: string): string[] {
  const text = readSql(findFile(typeName, path.join(proceduresDir, '_types'))!);
  const body = /AS\s+TABLE\s*\(([\s\S]*)\)\s*;/i.exec(text)![1];
  return body
    .split(/,\s*\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^PRIMARY\s+KEY/i.test(l))
    .map((l) => l.split(/\s+/)[0]);
}

/** Executor ghi lại mọi lời gọi SP để kiểm tên và tham số. */
function recorder() {
  const calls: { procedure: string; params: ProcParams }[] = [];
  const exec: ProcedureExecutor = {
    async query<T>(procedure: string, params: ProcParams = {}) {
      calls.push({ procedure, params });
      return [{ BatchID: 1, ReplacedRows: 0, InsertedRows: 0, NewSuppliers: 0, UpdatedRows: 0, KeptNewerRows: 0 }] as unknown as T[];
    },
    async queryMulti(procedure: string, params: ProcParams = {}) {
      calls.push({ procedure, params });
      return [[{ PreviousDate: null }], []] as never;
    },
    async execute(procedure: string, params: ProcParams = {}) {
      calls.push({ procedure, params });
      return [];
    },
  };
  return { calls, tx: new SqlImportTransaction(exec) };
}

async function callEverything() {
  const { calls, tx } = recorder();
  await tx.createBatch({
    batchType: 'ONHAND',
    snapshotDate: '2026-10-05',
    cutoffDate: '2026-10-06',
    periodMonth: null,
    fileName: 'f.xlsx',
    fileChecksum: 'a'.repeat(64),
    totalRows: 1,
    validRows: 1,
    importedBy: 1,
    notes: null,
  });
  await tx.writeOnHand(1, [{ factoryId: 1, materialId: 1, sohKg: 1 }]);
  await tx.writeMovement(1, []);
  await tx.writePoPending(1, [], []);
  await tx.writePoReceipt(1, { fromDate: '2026-10-05', toDate: '2026-10-05' }, []);
  await tx.writeTransfer(1, []);
  await tx.writeForecast(1, 41, []);
  await tx.writeQualityIssues(1, [{ ruleCode: 'X', severity: 'WARNING', factoryId: null, materialId: null, detail: 'd' }]);
  await tx.getPreviousMovement('2026-10-05');
  await tx.getReceiptsBetween('2026-10-05', '2026-10-05');
  await tx.writeAudit({ userId: 1, username: 'u', action: 'import.daily-set', result: 'SUCCESS' });
  return calls;
}

describe('repository ↔ file SQL của F03b', () => {
  it('mọi SP repository gọi đều có file database/procedures/<module>/<tên>.sql, tên đúng usp_Import_* hoặc usp_Audit_Write', async () => {
    const calls = await callEverything();
    expect([...new Set(calls.map((c) => c.procedure))].sort()).toEqual([
      'usp_Audit_Write',
      'usp_Import_CreateBatch',
      'usp_Import_Forecast',
      'usp_Import_GetPreviousMovement',
      'usp_Import_GetReceiptsBetween',
      'usp_Import_Movement',
      'usp_Import_OnHand',
      'usp_Import_PoPending',
      'usp_Import_PoReceipt',
      'usp_Import_Transfer',
      'usp_Import_WriteQualityIssues',
    ]);
    for (const c of calls) expect(findFile(c.procedure), c.procedure).not.toBeNull();
  });

  it('tham số truyền vào đúng tên tham số của SP; không thiếu tham số bắt buộc (không có giá trị mặc định)', async () => {
    for (const { procedure, params } of await callEverything()) {
      const declared = declaredParams(procedure);
      const names = declared.map((d) => d.name);
      for (const key of Object.keys(params)) expect(names, `${procedure}: tham số @${key} không có trong SP`).toContain(key);
      for (const d of declared.filter((x) => !x.hasDefault)) {
        expect(Object.keys(params), `${procedure}: thiếu tham số bắt buộc @${d.name}`).toContain(d.name);
      }
    }
  });

  it('tham số TVP: kiểu bảng khai trong SP trùng tên kiểu của sql.Table gửi đi', async () => {
    for (const { procedure, params } of await callEverything()) {
      for (const d of declaredParams(procedure).filter((x) => /^dbo\./i.test(x.type))) {
        const table = params[d.name]?.value as sql.Table | undefined;
        expect(table, `${procedure}: @${d.name} phải là TVP`).toBeInstanceOf(sql.Table);
        expect(`${table!.schema}.${table!.name}`.toLowerCase(), `${procedure}: @${d.name}`).toBe(d.type.toLowerCase());
      }
    }
  });
});

describe('TVP: cột và thứ tự cột khớp CREATE TYPE', () => {
  const cases: [string, sql.Table][] = [
    ['ImportSohList', importTvps.soh([])],
    ['ImportMovementList', importTvps.movement([])],
    ['ImportPoPendingList', importTvps.poPending([])],
    ['ImportNewSupplierList', importTvps.newSuppliers([])],
    ['ImportPoReceiptList', importTvps.poReceipt([])],
    ['ImportTransferList', importTvps.transfer([])],
    ['ImportForecastList', importTvps.forecast([])],
    ['ImportQualityIssueList', importTvps.issues([])],
  ];

  it.each(cases)('%s', (typeName, table) => {
    expect(table.columns.map((c) => c.name)).toEqual(typeColumns(typeName));
    expect(`${table.schema}.${table.name}`).toBe(`dbo.${typeName}`);
  });

  it('mỗi dòng dữ liệu có đủ số ô bằng số cột (thứ tự giá trị khớp thứ tự cột)', () => {
    const t = importTvps.movement([{ factoryId: 1, materialId: 2, qty: { begin: 1, receive: 2, wipIssue: 3, transferIn: 4, transferOut: 5, adjust: -6, closed: 7 } }]);
    expect(t.rows[0]).toEqual([1, 2, 1, 2, 3, 4, 5, -6, 7]);
    const po = importTvps.poPending([
      { factoryId: 1, supplierCode: 'V', docType: 'PAG', poNumber: 'P', materialId: 2, orderedQtyKg: 10, receivedQtyKg: 4, remainingQtyKg: 6, deliveryDate: '2026-10-05', lineStatus: 'Effective', poNote: null },
    ]);
    expect(po.rows[0]).toEqual([1, 'V', 'PAG', 'P', 2, 10, 4, 6, '2026-10-05', 'Effective', null]);
    const to = importTvps.transfer([
      { transferNumber: 'T', materialId: 2, fromFactoryId: 1, toFactoryId: 3, status: 'Received', shippedDate: '2026-10-01', receivedDate: '2026-10-03', qty: { transfer: 9, shipped: 8, received: 7, posted: 6, scrapped: 1 } },
    ]);
    expect(to.rows[0]).toEqual(['T', 2, 1, 3, 'Received', '2026-10-01', '2026-10-03', 9, 8, 7, 6, 1]);
  });
});

describe('ràng buộc cấu trúc của SP ghi (G3, G7, đặc tả 8.3) đọc từ file', () => {
  const writers = ['usp_Import_OnHand', 'usp_Import_Movement', 'usp_Import_PoPending', 'usp_Import_PoReceipt', 'usp_Import_Transfer', 'usp_Import_Forecast'];

  it.each(writers)('%s: bọc BEGIN TRANSACTION … COMMIT, ROLLBACK trong CATCH rồi THROW', (name) => {
    const text = readSql(findFile(name)!);
    expect(text).toMatch(/BEGIN\s+TRANSACTION/i);
    expect(text).toMatch(/COMMIT\s+TRANSACTION/i);
    expect(text).toMatch(/BEGIN\s+CATCH[\s\S]*ROLLBACK\s+TRANSACTION[\s\S]*THROW\s*;/i);
    expect(text).toMatch(/SET\s+XACT_ABORT\s+ON/i);
  });

  it('OnHand, Movement, PoPending: xóa theo SnapshotDate rồi chèn; PoReceipt: xóa theo khoảng ngày nhận; Forecast: xóa theo (tháng, version)', () => {
    expect(readSql(findFile('usp_Import_OnHand')!)).toMatch(/DELETE\s+FROM\s+dbo\.fact_Inventory_SOH\s+WHERE\s+SnapshotDate\s*=\s*@SnapshotDate/i);
    expect(readSql(findFile('usp_Import_Movement')!)).toMatch(/DELETE\s+FROM\s+dbo\.fact_Inventory_Movement\s+WHERE\s+SnapshotDate\s*=\s*@SnapshotDate/i);
    expect(readSql(findFile('usp_Import_PoPending')!)).toMatch(/DELETE\s+FROM\s+dbo\.fact_PO_Pending\s+WHERE\s+SnapshotDate\s*=\s*@SnapshotDate/i);
    expect(readSql(findFile('usp_Import_PoReceipt')!)).toMatch(/DELETE\s+FROM\s+dbo\.fact_PO_Receipt\s+WHERE\s+InventoryDate\s+BETWEEN\s+@FromDate\s+AND\s+@ToDate/i);
    // AC-SUP-03.3 (BR-56): xóa theo (tháng, version, nhà máy có trong @Rows), không xóa nhà máy khác
    expect(readSql(findFile('usp_Import_Forecast')!)).toMatch(
      /DELETE\s+f\s+FROM\s+dbo\.fact_Demand_Forecast\s+f\s+WHERE\s+f\.PeriodMonth\s*=\s*@PeriodMonth\s+AND\s+f\.VersionDate\s*=\s*@VersionDate\s+AND\s+f\.FactoryID\s+IN\s*\(\s*SELECT\s+r\.FactoryID\s+FROM\s+@Rows\s+r\s*\)/i,
    );
  });

  it('BR-19a: usp_Import_Transfer không DELETE fact_Internal_Transfer; chỉ ghi đè khi ngày chốt lần nạp >= ngày chốt đã ghi dòng', () => {
    const text = readSql(findFile('usp_Import_Transfer')!);
    expect(text).not.toMatch(/DELETE\s+FROM\s+dbo\.fact_Internal_Transfer/i);
    expect(text).toMatch(/b\.SnapshotDate\s*<=\s*@SnapshotDate/i);
  });

  it('SP chỉ đọc không mở transaction ghi; SP đọc không INSERT / UPDATE / DELETE', () => {
    for (const name of ['usp_Import_GetReference', 'usp_Import_LookupReceipts', 'usp_Import_GetLatest', 'usp_Import_GetPreviousMovement', 'usp_Import_GetReceiptsBetween', 'usp_Import_ListBatches', 'usp_Import_ListIssues']) {
      const text = readSql(findFile(name)!);
      expect(text, name).not.toMatch(/\b(?:INSERT\s+INTO|UPDATE\s+\w|DELETE\s+FROM|MERGE\s)/i);
      expect(text, name).not.toMatch(/BEGIN\s+TRANSACTION/i);
    }
  });

  it('danh sách phân trang/sắp xếp/lọc ở SP: ListBatches, ListIssues có @Offset, @Limit, @SortColumn, @SortDesc và @Search', () => {
    for (const name of ['usp_Import_ListBatches', 'usp_Import_ListIssues']) {
      expect(declaredParams(name).map((p) => p.name)).toEqual(expect.arrayContaining(['Search', 'SortColumn', 'SortDesc', 'Offset', 'Limit']));
    }
  });

  it('AC-SUP-12.4: usp_Import_ListIssues trả FileChecksum ở đầu lần nạp (tìm file cũ đặt tên theo SHA-256); repository đọc cột này', () => {
    const text = readSql(findFile('usp_Import_ListIssues')!);
    const head = /SELECT\s+b\.BatchID[\s\S]*?FROM\s+dbo\.sys_Import_Batch\s+b/i.exec(text)?.[0] ?? '';
    expect(head).toMatch(/\bb\.FileChecksum\b/);
    const repo = readFileSync(path.resolve(__dirname, '../../src/modules/import/repositories/sql-import-history.repository.ts'), 'utf8');
    expect(repo).toMatch(/fileChecksum: head\.FileChecksum \?\? null/);
  });
});
