// Xuất Excel kế hoạch giao (US-DEL-01) và chụp lịch gửi NCC (US-DEL-02): phần hàm thuần của client/src/delivery-plans/ (planTrips, planExport, snapshotModel,
// zipStore) chạy được ở đây (client chưa có bộ chạy test riêng, như deliveryPlanView.test.ts). Đáp án tính tay ghi cạnh từng ca. Phần canvas và hộp thoại
// (vẽ ảnh, tải file) cần trình duyệt nên đo ở Playwright MCP, ghi ở TRUY-VET-AC.md.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32 } from 'node:zlib';
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';

type Status = 'draft' | 'done' | 'partial' | 'late' | 'planned';
interface Trip {
  lineKey: string;
  day: number;
  tons: number;
  factoryCode: string;
  materialCode: string;
  materialName: string;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  poNumber: string | null;
  note: string;
  received: number;
  status: Status;
  unsaved: boolean;
}
interface DraftLine {
  key: string;
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  poNumber: string | null;
  note: string | null;
  cells: string[];
  received: number[];
  short: number[] | null;
  draft?: boolean;
}
interface PlanLine {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  poNumber: string | null;
  note: string | null;
  planned: (number | null)[];
  received: number[];
  short: number[];
  plannedTotal: number;
  receivedTotal: number;
  shortTotal: number;
}
type Cell = string | number | { date: string };
interface Labels {
  sheet: string;
  headers: string[];
  noPo: string;
  weekdays: string[];
  status: Record<Status, string>;
}
interface Block {
  supplierCode: string;
  supplierName: string;
  shortName: string | null;
  tons: number;
  items: Record<string, unknown>[];
}
interface Model {
  factories: string[];
  suppliers: { code: string; name: string }[];
  days: { iso: string; weekday: number; isToday: boolean; tons: number; trips: number; suppliers: Block[] }[];
  totalTons: number;
}
type ExportKind = 'scope' | 'factory' | 'supplier' | 'category' | 'material';
interface Scope {
  factory: string;
  supplier: string;
  category: string;
}
interface GroupsModule {
  EXPORT_KINDS: ExportKind[];
  filterSnapshotTrips(trips: Trip[], scope: Scope, categoryOf: (code: string) => string): Trip[];
  snapshotCategories(trips: Trip[], categoryOf: (code: string) => string): string[];
  groupSnapshotTrips(kind: ExportKind, trips: Trip[], scope: Scope, categoryOf: (code: string) => string): (Scope & { label: string; material: string; trips: Trip[] })[];
  fileSafe(label: string): string;
  groupFileName(label: string, weekStart: string): string;
  exportZipName(kind: ExportKind, weekStart: string): string;
}
interface SnapScope extends Scope {
  weekStart: string;
}
interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface StoreModule {
  isSent(st: StorageLike | null, scope: SnapScope): boolean;
  markSent(st: StorageLike | null, scope: SnapScope, rows: number, now: Date): boolean;
  unmarkSent(st: StorageLike | null, scope: SnapScope): boolean;
  sentCountOfWeek(st: StorageLike | null, weekStart: string): number;
  logOfWeek(st: StorageLike | null, weekStart: string): ({ scope: SnapScope; sent: boolean; at: string; rows: number })[];
  noteOf(st: StorageLike | null, scope: SnapScope): string;
  setNote(st: StorageLike | null, scope: SnapScope, text: string): void;
  browserStorage(): StorageLike | null;
}
interface TripsModule {
  tripStatus(dayIso: string, todayIso: string, planned: number, received: number, unsaved: boolean): Status;
  tripsFromDraft(rows: DraftLine[], days: string[], todayIso: string, baseline: Record<string, string[]>): Trip[];
  tripsFromSaved(lines: PlanLine[], days: string[], todayIso: string): Trip[];
}
interface ExportModule {
  planExportRows(trips: Trip[], days: string[], labels: Labels): Cell[][];
  toSheetCells(rows: Cell[][]): { t: 's' | 'n'; v: string | number; z?: string }[][];
  planExportFileName(weekStart: string): string;
  excelSerial(iso: string): number;
}
interface ModelModule {
  snapshotSuppliers(saved: Trip[], factory: string): { code: string; name: string; shortName: string | null }[];
  snapshotFactories(saved: Trip[]): string[];
  buildSnapshotModel(trips: Trip[], days: string[], todayIso: string): Model | null;
  snapshotRows(trips: Trip[]): number;
  cleanNote(s: string): string;
  NOTE_MAX: number;
  snapshotLayout(model: { suppliers: { code: string; name: string }[] }): { supplierBlocks: boolean; tripCount: boolean };
  snapshotDaySummary(layout: { supplierBlocks: boolean; tripCount: boolean }, day: { trips: number }): { tripCount: boolean; tons: boolean };
}
interface ZipTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}
interface ZipModule {
  buildZip(entries: { name: string; data: Uint8Array }[], at?: ZipTime): Blob;
  dosDateTime(t: ZipTime): { date: number; time: number };
  zipTimeIn(at: Date, timeZone: string): ZipTime;
}

const clientDir = path.resolve(__dirname, '../../../client/src/delivery-plans');
const load = async <T>(file: string) => (await import(/* @vite-ignore */ pathToFileURL(path.join(clientDir, file)).href)) as T;
const trips = await load<TripsModule>('planTrips.ts');
const exporter = await load<ExportModule>('planExport.ts');
const snap = await load<ModelModule>('snapshotModel.ts');
const zip = await load<ZipModule>('zipStore.ts');
const groups = await load<GroupsModule>('snapshotGroups.ts');
const store = await load<StoreModule>('snapshotStore.ts');
const sentLogic = await load<{
  sentSupplierCodes(log: Array<{ scope: { supplier: string }; sent: boolean }>): Set<string>;
  sortBySent<T extends { code: string }>(list: T[], sent: Set<string>): T[];
  sentSummary(codes: string[], sent: Set<string>): { sent: number; total: number };
}>('snapshotSent.ts');

const DAYS = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'];
const TODAY = '2026-10-21'; // Thứ 4
const NO_SCOPE: Scope = { factory: '', supplier: '', category: '' };
const labels: Labels = {
  sheet: 'S',
  headers: ['H1', 'H2'],
  noPo: 'Không PO',
  weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
  status: { draft: 'Nháp', done: 'Đủ', partial: 'Một phần', late: 'Trễ', planned: 'Dự kiến' },
};
const cells = (o: Record<number, string>) => Array.from({ length: 7 }, (_, d) => o[d] ?? '');
const nums = (o: Record<number, number>) => Array.from({ length: 7 }, (_, d) => o[d] ?? 0);

function draftLine(key: string, o: Partial<DraftLine> = {}): DraftLine {
  return {
    key,
    factoryId: 1,
    factoryCode: 'HG',
    materialId: 10,
    materialCode: 'NL-A',
    materialName: 'Nguyên liệu A',
    supplierId: 1,
    supplierCode: 'S1',
    supplierName: 'NCC Một',
    supplierShortName: null,
    poNumber: 'PO1',
    note: null,
    cells: cells({}),
    received: nums({}),
    short: nums({}),
    ...o,
  };
}
const planLine = (o: Partial<PlanLine> = {}): PlanLine => ({
  factoryId: 1,
  factoryCode: 'HG',
  materialId: 10,
  materialCode: 'NL-A',
  materialName: 'Nguyên liệu A',
  supplierId: 1,
  supplierCode: 'S1',
  supplierName: 'NCC Một',
  supplierShortName: null,
  poNumber: 'PO1',
  note: null,
  planned: [null, null, null, null, null, null, null],
  received: nums({}),
  short: nums({}),
  plannedTotal: 0,
  receivedTotal: 0,
  shortTotal: 0,
  ...o,
});
const baselineOf = (rows: DraftLine[]) => Object.fromEntries(rows.map((r) => [r.key, r.cells]));

describe('US-DEL-01: dựng chuyến từ lưới đang thấy', () => {
  it('AC-DEL-01.1: mỗi (dòng, ngày có tấn > 0) là một chuyến; ô trống, 0, âm, chữ không phải chuyến', () => {
    const row = draftLine('a', { cells: cells({ 0: '2', 2: '1,5', 3: '0', 4: 'abc', 5: '-1' }), short: nums({}) });
    const out = trips.tripsFromDraft([row], DAYS, TODAY, baselineOf([row]));
    // đáp án tính tay: ngày 0 (2 tấn) và ngày 2 (1,5 → 1.5 tấn); 0, "abc", -1 bị bỏ
    expect(out.map((t) => [t.day, t.tons])).toEqual([
      [0, 2],
      [2, 1.5],
    ]);
  });

  it('AC-DEL-01.2: dòng nháp "Đề xuất" và ô sửa chưa lưu có trạng thái Nháp, số đã nhận chưa lưu = 0', () => {
    const saved = draftLine('s', { cells: cells({ 0: '3', 1: '4' }), received: nums({ 0: 3, 1: 2 }), short: nums({}) });
    const base = baselineOf([saved]);
    // ô ngày 1 sửa 4 → 5 (chưa lưu); ô ngày 0 giữ nguyên
    const edited = { ...saved, cells: cells({ 0: '3', 1: '5' }) };
    const suggested = draftLine('d', { cells: cells({ 4: '6' }), short: null, draft: true });
    const out = trips.tripsFromDraft([edited, suggested], DAYS, TODAY, base);
    const by = (key: string, day: number) => out.find((t) => t.lineKey === key && t.day === day)!;
    expect(by('s', 0)).toMatchObject({ status: 'done', unsaved: false, received: 3 }); // quá hạn, nhận 3 ≥ 3 → Đủ
    expect(by('s', 1)).toMatchObject({ status: 'draft', unsaved: true, received: 0, tons: 5 });
    expect(by('d', 4)).toMatchObject({ status: 'draft', unsaved: true, received: 0 });
  });

  it('AC-DEL-01.2: trạng thái chuyến đã lưu theo ngày so với hôm nay (đủ, một phần, trễ, dự kiến)', () => {
    // hôm nay 21/10: ngày 19 và 20 đã qua; 21 trở đi là dự kiến
    expect(trips.tripStatus('2026-10-19', TODAY, 4, 4, false)).toBe('done');
    expect(trips.tripStatus('2026-10-19', TODAY, 4, 1, false)).toBe('partial');
    expect(trips.tripStatus('2026-10-20', TODAY, 4, 0, false)).toBe('late');
    expect(trips.tripStatus('2026-10-21', TODAY, 4, 0, false)).toBe('planned');
    expect(trips.tripStatus('2026-10-24', TODAY, 4, 0, true)).toBe('draft');
  });

  it('AC-DEL-01.2: chỉ dòng đang hiện (sau lọc) vào file: dòng bị lọc ẩn không được truyền vào', () => {
    const a = draftLine('a', { cells: cells({ 0: '1' }), short: nums({}) });
    const b = draftLine('b', { supplierId: 2, supplierCode: 'S2', cells: cells({ 0: '9' }), short: nums({}) });
    const out = trips.tripsFromDraft([a], DAYS, TODAY, baselineOf([a, b]));
    expect(out.map((t) => t.lineKey)).toEqual(['a']);
  });
});

describe('US-DEL-01: hàng và ô Excel', () => {
  const trip = (o: Partial<Trip>): Trip => ({
    lineKey: 'k', day: 0, tons: 2, factoryCode: 'HG', materialCode: 'M1', materialName: 'N1', supplierCode: 'S1', supplierName: 'NCC 1',
    supplierShortName: 'NCC1', poNumber: 'PO1', note: '', received: 0, status: 'planned', unsaved: false, ...o,
  });

  it('AC-DEL-01.1: có hàng tiêu đề, 13 cột (cả tên viết tắt NCC, Q-130), PO trống → "Không PO", ngày là ô ngày, xếp theo ngày rồi nhà máy, NL, NCC', () => {
    const rows = exporter.planExportRows(
      [
        trip({ day: 2, tons: 5, materialCode: 'M2' }),
        trip({ day: 0, poNumber: null, status: 'draft', factoryCode: 'HG', materialCode: 'M1', supplierCode: 'S9' }),
        trip({ day: 0, factoryCode: 'BD', materialCode: 'M9' }),
        trip({ day: 0, factoryCode: 'HG', materialCode: 'M1', supplierCode: 'S1' }),
      ],
      DAYS,
      labels,
    );
    expect(rows[0]).toEqual(['H1', 'H2']);
    expect(rows).toHaveLength(5);
    // ngày 0: BD trước HG; trong HG/M1: S1 trước S9; rồi ngày 2
    expect(rows.slice(1).map((r) => [r[0], r[1], r[3], (r[7] as { date: string }).date])).toEqual([
      ['BD', 'M9', 'S1', '2026-10-19'],
      ['HG', 'M1', 'S1', '2026-10-19'],
      ['HG', 'M1', 'S9', '2026-10-19'],
      ['HG', 'M2', 'S1', '2026-10-21'],
    ]);
    expect(rows[3]).toEqual(['HG', 'M1', 'N1', 'S9', 'NCC 1', 'NCC1', 'Không PO', { date: '2026-10-19' }, 'T2', 2, 0, 'Nháp', '']);
    expect(rows[4][9]).toBe(5);
    expect(rows.slice(1).every((r) => r.length === 13)).toBe(true);
  });

  it('AC-DEL-01.4: không có chuyến → chỉ còn hàng tiêu đề', () => {
    expect(exporter.planExportRows([], DAYS, labels)).toEqual([['H1', 'H2']]);
  });

  it('AC-DEL-01.1: tên file ke-hoach-giao-<yyyyMMdd của Thứ 2>.xlsx', () => {
    expect(exporter.planExportFileName('2026-10-19')).toBe('ke-hoach-giao-20261019.xlsx');
  });

  it('AC-DEL-01.2: số lượng là ô số, ngày là ô ngày (serial Excel), còn lại là ô chữ', () => {
    const cellsOut = exporter.toSheetCells(exporter.planExportRows([trip({ received: 1.25 })], DAYS, labels));
    const body = cellsOut[1];
    expect(body[7]).toEqual({ t: 'n', v: 46314, z: 'dd/mm/yyyy' }); // 19/10/2026 = 46314 (tính tay: 30/12/1899 → 19/10/2026)
    expect(body[9]).toMatchObject({ t: 'n', v: 2 });
    expect(body[10]).toMatchObject({ t: 'n', v: 1.25 });
    expect(body[0]).toEqual({ t: 's', v: 'HG' });
    expect(exporter.excelSerial('2026-10-19')).toBe(46314);
  });

  it('AC-DEL-01.4: ô chữ bắt đầu bằng = + - @ ghi dạng chữ, ghi rồi đọc lại không có công thức', () => {
    const risky = ['=1+1', '+SUM(A1)', '-2+3', '@A1'];
    const rows = exporter.planExportRows(
      risky.map((name, i) => trip({ materialName: name, note: name, day: i })),
      DAYS,
      labels,
    );
    const sheet = XLSX.utils.aoa_to_sheet(exporter.toSheetCells(rows) as XLSX.CellObject[][]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'S');
    const back = XLSX.read(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), { type: 'array' }).Sheets.S;
    risky.forEach((text, i) => {
      const name = back[`C${i + 2}`]; // cột C = tên nguyên liệu
      const note = back[`M${i + 2}`]; // cột M = ghi chú
      for (const c of [name, note]) {
        expect(c.t).toBe('s');
        expect(c.v).toBe(text);
        expect(c.f).toBeUndefined();
      }
    });
  });
});

describe('Q-130: tên viết tắt NCC đi theo chuyến', () => {
  it('AC-SUP-06.16: chuyến đã lưu và chuyến từ lưới mang tên viết tắt; thiếu thì null; xuất Excel để ô trống', () => {
    const line = planLine({ supplierShortName: 'Hóa chất VN', planned: [2, null, null, null, null, null, null] });
    expect(trips.tripsFromSaved([line], DAYS, TODAY)[0].supplierShortName).toBe('Hóa chất VN');
    const row = draftLine('a', { supplierShortName: 'ABC', cells: cells({ 0: '2' }) });
    expect(trips.tripsFromDraft([row], DAYS, TODAY, baselineOf([row]))[0].supplierShortName).toBe('ABC');
    const noShort = trips.tripsFromSaved([planLine({ planned: [2, null, null, null, null, null, null] })], DAYS, TODAY);
    expect(noShort[0].supplierShortName).toBeNull();
    expect(exporter.planExportRows(noShort, DAYS, labels)[1].slice(3, 6)).toEqual(['S1', 'NCC Một', '']);
  });

  it('AC-SUP-06.16: danh sách NCC của ảnh lịch mang cả tên đầy đủ lẫn tên viết tắt', () => {
    const saved = trips.tripsFromSaved([planLine({ supplierShortName: 'NCC-1', planned: [2, null, null, null, null, null, null] })], DAYS, TODAY);
    expect(snap.snapshotSuppliers(saved, '')).toEqual([{ code: 'S1', name: 'NCC Một', shortName: 'NCC-1' }]);
  });
});

describe('US-DEL-02: ảnh lịch gửi NCC', () => {
  const lines = [
    planLine({ supplierId: 1, supplierCode: 'S1', supplierName: 'NCC Một', factoryCode: 'HG', materialCode: 'NL-A', materialName: 'Nguyên liệu A', poNumber: 'PO1', note: 'ghi chú nội bộ XYZ', planned: [2, null, 3.5, null, null, null, null], received: nums({ 0: 2 }), short: nums({ 2: 3.5 }) }),
    planLine({ supplierId: 1, supplierCode: 'S1', supplierName: 'NCC Một', factoryCode: 'BD', materialCode: 'NL-B', materialName: 'Nguyên liệu B', poNumber: null, planned: [null, null, 1, null, null, null, null] }),
    planLine({ supplierId: 2, supplierCode: 'S2', supplierName: 'NCC Hai bí mật', factoryCode: 'HG', materialCode: 'NL-C', materialName: 'Nguyên liệu C', poNumber: 'PO9', planned: [null, 7, null, null, null, null, null] }),
    // NCC chỉ có dòng không có tấn: không phải chuyến
    planLine({ supplierId: 3, supplierCode: 'S3', supplierName: 'NCC Ba', planned: [null, null, null, null, null, null, null] }),
  ];
  const saved = trips.tripsFromSaved(lines, DAYS, TODAY);
  const cat = () => '';
  const of = (sc: Partial<Scope>) => groups.filterSnapshotTrips(saved, { ...NO_SCOPE, ...sc }, cat);

  it('AC-DEL-02.2: chuyến đã lưu lấy từ dữ liệu server: không có ô nháp, số đã nhận là số server trả', () => {
    expect(saved).toHaveLength(4); // 2 + 1 + 1 chuyến
    expect(saved.every((t) => !t.unsaved && t.status !== 'draft')).toBe(true);
    expect(saved.find((t) => t.materialCode === 'NL-A' && t.day === 0)!.received).toBe(2);
  });

  it('AC-DEL-02.7: danh sách NCC chỉ gồm NCC có chuyến đã lưu; chọn nhà máy thì chỉ NCC có chuyến ở nhà máy đó', () => {
    expect(snap.snapshotSuppliers(saved, '').map((s) => s.code)).toEqual(['S1', 'S2']); // S3 không có chuyến
    expect(snap.snapshotSuppliers(saved, 'BD').map((s) => s.code)).toEqual(['S1']);
    expect(snap.snapshotFactories(saved)).toEqual(['BD', 'HG']);
    expect(snap.buildSnapshotModel(groups.filterSnapshotTrips(saved, { factory: '', supplier: 'S3', category: '' }, cat), DAYS, TODAY)).toBeNull();
    expect(snap.buildSnapshotModel(groups.filterSnapshotTrips(saved, { factory: 'BD', supplier: 'S2', category: '' }, cat), DAYS, TODAY)).toBeNull();
    expect(snap.snapshotSuppliers([], '')).toEqual([]);
  });

  it('AC-DEL-02.1: ảnh NCC S1 có 7 cột Thứ 2 → CN, khối NCC, mỗi chuyến đủ nhà máy, mã + tên NL, tấn, PO; mỗi cột có số chuyến, tổng tấn, HÔM NAY', () => {
    const m = snap.buildSnapshotModel(of({ supplier: 'S1' }), DAYS, TODAY)!;
    expect(m.days.map((d) => d.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(m.days[0].suppliers).toEqual([
      { supplierCode: 'S1', supplierName: 'NCC Một', shortName: null, tons: 2, items: [{ factoryCode: 'HG', materialCode: 'NL-A', materialName: 'Nguyên liệu A', tons: 2, poNumber: 'PO1' }] },
    ]);
    // Thứ 4: BD trước HG; BD không PO
    expect(m.days[2].suppliers[0].items.map((i) => [i.factoryCode, i.tons, i.poNumber])).toEqual([
      ['BD', 1, null],
      ['HG', 3.5, 'PO1'],
    ]);
    expect(m.days.map((d) => d.tons)).toEqual([2, 0, 4.5, 0, 0, 0, 0]); // 3,5 + 1 = 4,5
    expect(m.days.map((d) => d.trips)).toEqual([1, 0, 2, 0, 0, 0, 0]);
    expect(m.days.map((d) => d.isToday)).toEqual([false, false, true, false, false, false, false]); // TODAY = Thứ 4
    expect(m.totalTons).toBe(6.5);
    expect(m.days[6].suppliers).toEqual([]); // Chủ nhật trống → cột để trống (AC-DEL-02.12)
    expect(m.factories).toEqual(['BD', 'HG']); // chú giải chip nhà máy
    expect(m.suppliers).toEqual([{ code: 'S1', name: 'NCC Một' }]);
  });

  it('AC-DEL-02.3: ảnh NCC X không chứa NCC khác, ghi chú dòng, đã nhận, còn thiếu, trạng thái chuyến; mục chỉ có 5 trường', () => {
    const m = snap.buildSnapshotModel(of({ supplier: 'S1' }), DAYS, TODAY)!;
    const text = JSON.stringify(m);
    for (const forbidden of ['NCC Hai', 'S2', 'ghi chú nội bộ', 'XYZ', 'received', '"short"', 'stock', 'note', 'status', 'late', 'partial']) expect(text).not.toContain(forbidden);
    for (const d of m.days) for (const b of d.suppliers) for (const it of b.items) expect(Object.keys(it).sort()).toEqual(['factoryCode', 'materialCode', 'materialName', 'poNumber', 'tons']);
  });

  it('AC-DEL-02.3, AC-DEL-02.8: xuất theo NCC thì mỗi ảnh chỉ có đúng một NCC', () => {
    for (const g of groups.groupSnapshotTrips('supplier', saved, NO_SCOPE, cat)) {
      const m = snap.buildSnapshotModel(g.trips, DAYS, TODAY)!;
      expect(m.suppliers.map((s) => s.code)).toEqual([g.supplier]);
      expect(m.days.flatMap((d) => d.suppliers.map((b) => b.supplierCode)).every((c) => c === g.supplier)).toBe(true);
    }
  });

  it('AC-DEL-02.1: chọn thêm một nhà máy thì ảnh chỉ có chuyến nhà máy đó', () => {
    const m = snap.buildSnapshotModel(of({ factory: 'BD', supplier: 'S1' }), DAYS, TODAY)!;
    expect(m.factories).toEqual(['BD']);
    expect(m.days.flatMap((d) => d.suppliers.flatMap((b) => b.items.map((i) => i.factoryCode)))).toEqual(['BD']);
    expect(m.totalTons).toBe(1);
  });

  it('AC-DEL-02.12: ảnh một NCC (lọc NCC hoặc xuất theo NCC) không vẽ thanh khối NCC và dòng số chuyến', () => {
    expect(snap.snapshotLayout(snap.buildSnapshotModel(of({ supplier: 'S1' }), DAYS, TODAY)!)).toEqual({ supplierBlocks: false, tripCount: false });
    for (const g of groups.groupSnapshotTrips('supplier', saved, NO_SCOPE, cat)) expect(snap.snapshotLayout(snap.buildSnapshotModel(g.trips, DAYS, TODAY)!)).toEqual({ supplierBlocks: false, tripCount: false });
    // Lọc nhà máy HG nhưng "Tất cả NCC": HG có S1 (Thứ 2, Thứ 4) và S2 (Thứ 3) → nhiều NCC
    expect(snap.snapshotLayout(snap.buildSnapshotModel(of({ factory: 'HG' }), DAYS, TODAY)!)).toEqual({ supplierBlocks: true, tripCount: true });
  });

  it('AC-DEL-02.12: phạm vi "Tất cả NCC" chỉ còn một NCC (nhà máy BD chỉ có S1) cũng là ảnh một NCC', () => {
    const m = snap.buildSnapshotModel(of({ factory: 'BD' }), DAYS, TODAY)!;
    expect(m.suppliers.map((s) => s.code)).toEqual(['S1']);
    expect(snap.snapshotLayout(m)).toEqual({ supplierBlocks: false, tripCount: false });
  });

  it('AC-DEL-02.12: ảnh nhiều NCC giữ thanh khối NCC và dòng số chuyến như trước', () => {
    const m = snap.buildSnapshotModel(of({}), DAYS, TODAY)!;
    expect(m.suppliers.map((s) => s.code)).toEqual(['S1', 'S2']);
    expect(snap.snapshotLayout(m)).toEqual({ supplierBlocks: true, tripCount: true });
  });

  it('AC-DEL-02.13: ảnh nhiều NCC: ngày có chuyến ghi số chuyến + tổng tấn; ngày 0 chuyến (cả Chủ nhật) không "0 chuyến", không "0 t"', () => {
    const m = snap.buildSnapshotModel(of({}), DAYS, TODAY)!;
    const layout = snap.snapshotLayout(m);
    // S1: Thứ 2 (2 t), Thứ 4 (3,5 + 1); S2: Thứ 3 (7 t) → Thứ 5 → CN trống
    expect(m.days.map((d) => snap.snapshotDaySummary(layout, d))).toEqual([
      { tripCount: true, tons: true },
      { tripCount: true, tons: true },
      { tripCount: true, tons: true },
      { tripCount: false, tons: false },
      { tripCount: false, tons: false },
      { tripCount: false, tons: false },
      { tripCount: false, tons: false },
    ]);
  });

  it('AC-DEL-02.13: ảnh một NCC: ngày có chuyến chỉ ghi tổng tấn; ngày 0 chuyến không ghi gì (kể cả HÔM NAY trống)', () => {
    const m = snap.buildSnapshotModel(of({ supplier: 'S1' }), DAYS, TODAY)!;
    const layout = snap.snapshotLayout(m);
    expect(m.days.map((d) => snap.snapshotDaySummary(layout, d).tons)).toEqual([true, false, true, false, false, false, false]);
    expect(m.days.every((d) => !snap.snapshotDaySummary(layout, d).tripCount)).toBe(true);
    // Ngày trống mà là HÔM NAY: vẫn không ghi tổng tấn (nhãn HÔM NAY, viền vẫn vẽ ở canvas)
    expect(snap.snapshotDaySummary(layout, { trips: 0 })).toEqual({ tripCount: false, tons: false });
  });

  it('AC-DEL-02.1: khối NCC dùng tên viết tắt khi có (Q-130); ảnh nhiều NCC xếp khối theo mã', () => {
    const withShort = trips.tripsFromSaved([planLine({ supplierCode: 'S9', supplierName: 'Công ty Chín', supplierShortName: 'Chín', planned: [1, null, null, null, null, null, null] }), ...lines], DAYS, TODAY);
    const m = snap.buildSnapshotModel(withShort, DAYS, TODAY)!;
    expect(m.days[0].suppliers.map((b) => [b.supplierCode, b.shortName])).toEqual([
      ['S1', null],
      ['S9', 'Chín'],
    ]);
  });

  it('AC-DEL-02.3: ghi chú người chụp cắt khoảng trắng và tối đa 200 ký tự', () => {
    expect(snap.NOTE_MAX).toBe(200);
    expect(snap.cleanNote('  gửi trước 9h  ')).toBe('gửi trước 9h');
    expect(snap.cleanNote('x'.repeat(250))).toHaveLength(200);
  });

  it('AC-DEL-02.4: tên file lich-giao-<mã NCC>-<yyyyMMdd>.png, ký tự lạ trong mã thành _', () => {
    expect(groups.groupFileName('S1', '2026-10-19')).toBe('lich-giao-S1-20261019.png');
    expect(groups.groupFileName('A/B C', '2026-10-19')).toBe('lich-giao-A_B_C-20261019.png');
    expect(groups.exportZipName('supplier', '2026-10-19')).toBe('lich-giao-supplier-20261019.zip');
  });

  it('AC-DEL-02.9: số dòng ghi vào nhật ký = số dòng kế hoạch có chuyến trong phạm vi', () => {
    expect(snap.snapshotRows(of({ supplier: 'S1' }))).toBe(2); // NL-A (2 chuyến) + NL-B
    expect(snap.snapshotRows(saved)).toBe(3);
  });
});

describe('US-DEL-02: phạm vi và "Xuất theo" (AC-DEL-02.8, snapshotGroups.ts)', () => {
  const lines = [
    planLine({ supplierCode: 'S1', supplierName: 'NCC Một', factoryCode: 'HG', materialCode: 'NL-A', materialName: 'Vitamin A', planned: [2, null, null, null, null, null, null] }),
    planLine({ supplierCode: 'S1', supplierName: 'NCC Một', factoryCode: 'BD', materialCode: 'NL-B', materialName: 'Khoáng B', planned: [null, 1, null, null, null, null, null] }),
    planLine({ supplierCode: 'S2', supplierName: 'NCC Hai', factoryCode: 'HG', materialCode: 'NL-C', materialName: 'Không loại', planned: [null, null, 3, null, null, null, null] }),
  ];
  const saved = trips.tripsFromSaved(lines, DAYS, TODAY);
  const categories = new Map([
    ['NL-A', 'Vitamin'],
    ['NL-B', 'Khoáng'],
  ]);
  const cat = (code: string) => categories.get(code) ?? '';

  it('AC-DEL-02.8: lọc ba chiều nhà máy · NCC · loại hàng, rỗng = tất cả', () => {
    expect(groups.filterSnapshotTrips(saved, NO_SCOPE, cat)).toHaveLength(3);
    expect(groups.filterSnapshotTrips(saved, { factory: 'HG', supplier: '', category: '' }, cat).map((t) => t.materialCode)).toEqual(['NL-A', 'NL-C']);
    expect(groups.filterSnapshotTrips(saved, { factory: 'HG', supplier: 'S1', category: '' }, cat).map((t) => t.materialCode)).toEqual(['NL-A']);
    expect(groups.filterSnapshotTrips(saved, { factory: '', supplier: '', category: 'Khoáng' }, cat).map((t) => t.materialCode)).toEqual(['NL-B']);
    expect(groups.filterSnapshotTrips(saved, { factory: 'BD', supplier: 'S2', category: '' }, cat)).toEqual([]);
    expect(groups.snapshotCategories(saved, cat)).toEqual(['Khoáng', 'Vitamin']); // NL-C không có loại: không vào danh sách
  });

  it('AC-DEL-02.8: "Một ảnh theo bộ lọc" = đúng một nhóm, nhãn theo phạm vi; không có chuyến thì không có nhóm', () => {
    expect(groups.groupSnapshotTrips('scope', saved, NO_SCOPE, cat).map((g) => [g.label, g.trips.length])).toEqual([['tat-ca', 3]]);
    const only = groups.groupSnapshotTrips('scope', saved.slice(0, 1), { factory: 'HG', supplier: 'S1', category: 'Vitamin' }, cat);
    expect(only.map((g) => g.label)).toEqual(['HG-S1-Vitamin']);
    // chỉ chọn NCC: nhãn = mã NCC → tên file đúng AC-DEL-02.4
    expect(groups.groupSnapshotTrips('scope', saved.slice(0, 2), { factory: '', supplier: 'S1', category: '' }, cat)[0].label).toBe('S1');
    expect(groups.groupSnapshotTrips('scope', [], NO_SCOPE, cat)).toEqual([]);
    expect(groups.groupSnapshotTrips('factory', [], NO_SCOPE, cat)).toEqual([]);
  });

  it('AC-DEL-02.8: theo nhà máy / NCC / loại hàng / nguyên liệu: mỗi nhóm một ảnh, xếp theo nhãn, giữ phạm vi đang lọc', () => {
    const by = (k: ExportKind, scope = NO_SCOPE) => groups.groupSnapshotTrips(k, groups.filterSnapshotTrips(saved, scope, cat), scope, cat);
    expect(by('factory').map((g) => [g.label, g.factory, g.trips.length])).toEqual([
      ['BD', 'BD', 1],
      ['HG', 'HG', 2],
    ]);
    expect(by('supplier').map((g) => [g.label, g.supplier, g.trips.length])).toEqual([
      ['S1', 'S1', 2],
      ['S2', 'S2', 1],
    ]);
    expect(by('category').map((g) => [g.label, g.category])).toEqual([
      ['khac', ''],
      ['Khoáng', 'Khoáng'],
      ['Vitamin', 'Vitamin'],
    ]);
    expect(by('material').map((g) => [g.label, g.material])).toEqual([
      ['NL-A', 'NL-A Vitamin A'],
      ['NL-B', 'NL-B Khoáng B'],
      ['NL-C', 'NL-C Không loại'],
    ]);
    // giữ phạm vi: lọc NM HG rồi xuất theo NCC → nhóm mang factory HG
    expect(by('supplier', { factory: 'HG', supplier: '', category: '' }).map((g) => [g.label, g.factory, g.trips.length])).toEqual([
      ['S1', 'HG', 1],
      ['S2', 'HG', 1],
    ]);
    expect(groups.EXPORT_KINDS).toEqual(['scope', 'factory', 'supplier', 'category', 'material']);
  });

  it('AC-DEL-02.8: tên file ổn định, bỏ dấu, chặn ký tự cấm và dấu chấm đầu', () => {
    expect(groups.fileSafe('Khoáng')).toBe('Khoang');
    expect(groups.fileSafe('Đường & muối')).toBe('Duong___muoi');
    expect(groups.fileSafe('../../etc/passwd')).toBe('__.._etc_passwd');
    expect(groups.fileSafe('a\\b:c*?"<>|')).toBe('a_b_c______');
    expect(groups.fileSafe('')).toBe('_');
    expect(groups.fileSafe('x'.repeat(100))).toHaveLength(60);
    expect(groups.groupFileName('Khoáng', '2026-10-19')).toBe('lich-giao-Khoang-20261019.png');
    expect(groups.exportZipName('category', '2026-10-19')).toBe('lich-giao-category-20261019.zip');
    // gọi hai lần cho cùng kết quả (thứ tự file ổn định)
    expect(groups.groupSnapshotTrips('material', saved, NO_SCOPE, cat).map((g) => g.label)).toEqual(groups.groupSnapshotTrips('material', [...saved].reverse(), NO_SCOPE, cat).map((g) => g.label));
  });
});

describe('US-DEL-02: "Đã gửi" và nhật ký (AC-DEL-02.9, snapshotStore.ts chép test FE)', () => {
  const memory = (): StorageLike & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  };
  const scope = (over: Partial<SnapScope> = {}): SnapScope => ({ weekStart: '2026-10-19', factory: 'BD', supplier: '', category: '', ...over });
  const NOW = new Date('2026-10-20T08:00:00Z');

  it('AC-DEL-02.9: chụp xong đánh dấu đã gửi và còn sau khi đọc lại', () => {
    const st = memory();
    expect(store.isSent(st, scope())).toBe(false);
    expect(store.markSent(st, scope(), 5, NOW)).toBe(true);
    expect(store.isSent(st, scope())).toBe(true);
  });

  it('AC-DEL-02.9: khóa theo đúng phạm vi + tuần, phạm vi khác chưa gửi', () => {
    const st = memory();
    store.markSent(st, scope(), 5, NOW);
    expect(store.isSent(st, scope({ factory: 'HG' }))).toBe(false);
    expect(store.isSent(st, scope({ category: 'Vitamin' }))).toBe(false);
    expect(store.isSent(st, scope({ weekStart: '2026-10-26' }))).toBe(false);
  });

  it('AC-DEL-02.9: bỏ tick mở khóa nhưng giữ nhật ký', () => {
    const st = memory();
    store.markSent(st, scope(), 5, NOW);
    expect(store.unmarkSent(st, scope())).toBe(true);
    expect(store.isSent(st, scope())).toBe(false);
    expect(store.logOfWeek(st, '2026-10-19')).toHaveLength(1);
    expect(store.sentCountOfWeek(st, '2026-10-19')).toBe(0);
  });

  it('AC-DEL-02.9: đếm và nhật ký theo tuần, mới nhất trước', () => {
    const st = memory();
    store.markSent(st, scope(), 5, NOW);
    store.markSent(st, scope({ supplier: 'VL00007' }), 2, new Date('2026-10-20T09:00:00Z'));
    store.markSent(st, scope({ weekStart: '2026-10-26' }), 1, NOW);
    expect(store.sentCountOfWeek(st, '2026-10-19')).toBe(2);
    const log = store.logOfWeek(st, '2026-10-19');
    expect(log.map((e) => e.scope.supplier)).toEqual(['VL00007', '']);
    expect(log[0]).toMatchObject({ sent: true, rows: 2, at: '2026-10-20T09:00:00.000Z', scope: { weekStart: '2026-10-19', factory: 'BD', category: '' } });
  });

  it('AC-DEL-02.9: storage lỗi hoặc không có: không ném, coi như chưa gửi, markSent trả false (giao diện báo storageBlocked)', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(store.isSent(broken, scope())).toBe(false);
    expect(store.markSent(broken, scope(), 1, NOW)).toBe(false);
    expect(store.isSent(null, scope())).toBe(false);
    expect(store.markSent(null, scope(), 1, NOW)).toBe(false);
    expect(() => store.setNote(broken, scope(), 'x')).not.toThrow();
    expect(store.noteOf(broken, scope())).toBe('');
    expect(store.logOfWeek(broken, '2026-10-19')).toEqual([]);
    expect(store.browserStorage()).toBeNull(); // chạy ở Node: không có window
  });

  it('AC-DEL-02.9: dữ liệu hỏng trong storage bị bỏ qua (kể cả mục sai dạng)', () => {
    const st = memory();
    st.setItem('premixtrack_delivery_snapshots', '{not json');
    expect(store.isSent(st, scope())).toBe(false);
    expect(store.markSent(st, scope(), 1, NOW)).toBe(true);
    st.setItem('premixtrack_delivery_snapshots', JSON.stringify({ '2026-10-19|BD||': { sent: true }, '2026-10-19|HG||': { sent: true, at: 'x', rows: 1 }, '2026-10-19|||': 'rác' }));
    expect(store.logOfWeek(st, '2026-10-19')).toEqual([]);
    expect(store.isSent(st, scope())).toBe(false);
  });

  it('AC-DEL-02.9: ghi chú nhớ theo phạm vi, lưu riêng với trạng thái "Đã gửi"', () => {
    const st = memory();
    store.setNote(st, scope(), 'giao cổng 2');
    expect(store.noteOf(st, scope())).toBe('giao cổng 2');
    expect(store.noteOf(st, scope({ factory: 'HG' }))).toBe('');
    expect(store.isSent(st, scope())).toBe(false);
    expect([...st.data.keys()].sort()).toEqual(['premixtrack_delivery_snapshot_notes']);
  });
});

describe('US-DEL-02: NCC đã gửi trong ô chọn và bố cục hộp thoại (AC-DEL-02.15 → .20)', () => {
  const W = '2026-10-19';
  const NOW = new Date('2026-10-21T03:00:00Z');
  const codes = ['S1', 'S2', 'S3'];
  const list = codes.map((code) => ({ code }));
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const scopeOf = (supplier: string, factory = '', category = '', weekStart = W) => ({ weekStart, factory, supplier, category });
  const sentOf = (st: ReturnType<typeof memory>) => sentLogic.sentSupplierCodes(store.logOfWeek(st, W));
  const order = (st: ReturnType<typeof memory>) => sentLogic.sortBySent(list, sentOf(st)).map((x) => x.code);

  it('AC-DEL-02.15: phạm vi có đúng NCC (kể cả lọc nhà máy, loại hàng) đã tick là NCC đã gửi; "Tất cả NCC" và tuần khác không tính', () => {
    const st = memory();
    store.markSent(st, scopeOf(''), 3, NOW);
    store.markSent(st, scopeOf('S3', '', '', '2026-10-26'), 1, NOW);
    expect([...sentOf(st)]).toEqual([]);
    store.markSent(st, scopeOf('S1', 'BD', 'Khoáng'), 1, NOW);
    expect([...sentOf(st)]).toEqual(['S1']);
  });

  it('AC-DEL-02.15: chưa gửi lên trước, đã gửi xuống cuối, trong nhóm giữ thứ tự; không sửa mảng gốc', () => {
    const st = memory();
    store.markSent(st, scopeOf('S1'), 1, NOW);
    expect(order(st)).toEqual(['S2', 'S3', 'S1']);
    expect(list.map((x) => x.code)).toEqual(codes);
  });

  it('AC-DEL-02.16: dòng đếm chỉ tính NCC có chuyến trong tuần, mỗi NCC một lần', () => {
    expect(sentLogic.sentSummary(['S1', 'S1', 'S2', 'S3'], new Set(['S1', 'S9']))).toEqual({ sent: 1, total: 3 });
    expect(sentLogic.sentSummary([], new Set(['S1']))).toEqual({ sent: 0, total: 0 });
  });

  it('AC-DEL-02.17: bỏ tick hết thì mất ✓, về nhóm chưa gửi, số đếm giảm, phạm vi chụp lại được; còn phạm vi khác đang tick thì vẫn ✓', () => {
    const st = memory();
    store.markSent(st, scopeOf('S1'), 1, NOW);
    store.markSent(st, scopeOf('S1', 'BD'), 1, NOW);
    store.unmarkSent(st, scopeOf('S1'));
    expect(store.isSent(st, scopeOf('S1'))).toBe(false);
    expect([...sentOf(st)]).toEqual(['S1']);
    store.unmarkSent(st, scopeOf('S1', 'BD'));
    expect(order(st)).toEqual(codes);
    expect(sentLogic.sentSummary(codes, sentOf(st))).toEqual({ sent: 0, total: 3 });
  });

  const dialog = fs.readFileSync(path.join(clientDir, 'SnapshotDialog.tsx'), 'utf8');

  it('AC-DEL-02.15, AC-DEL-02.16: ô chọn NCC dùng thứ tự mới, chữ ✓ và dòng đếm', () => {
    expect(dialog).toContain('sortBySent(suppliers, sentCodes)');
    expect(dialog).toContain("sentCodes.has(x.code) ? '✓ ' : ''");
    expect(dialog).toContain('hint={s.supplierSent(');
  });

  it('AC-DEL-02.18: từ 1280 px hộp thoại hai cột, cột phải cuộn riêng, vẫn dùng Dialog chung', () => {
    expect(dialog).toContain("useMediaQuery('(min-width: 1280px)')");
    expect(dialog).toContain('<Dialog title={s.title} onClose={onClose} split>');
    expect(dialog).toContain('grid-cols-[minmax(0,1fr)_26rem]');
    expect(dialog).toContain('relative max-h-[30vh] overflow-y-auto'); // lịch sử mở ra thì cuộn trong khung ở đáy cột phải
  });

  it('AC-DEL-02.18, AC-DEL-02.19: mọi bề rộng lịch sử mặc định gập thành nút "Lịch sử chụp và gửi của tuần (n)", bấm mới mở', () => {
    expect(dialog).toContain('{log.length > 0 && logOpen && (');
    expect(dialog).not.toMatch(/split \|\| logOpen|!split && \(\s*<Button/);
    expect(dialog).toContain('onClick={() => setLogOpen((o) => !o)}');
    expect(dialog).toContain('aria-expanded={logOpen}');
    expect(dialog).toContain('s.logToggle(fmt.int(log.length))');
    expect(dialog).toContain('const [logOpen, setLogOpen] = useState(false)');
  });

  it('AC-DEL-02.20: ảnh xem trước là URL data: từ canvas, không dùng blob: (CSP img-src không có blob:)', () => {
    expect(dialog).toContain("canvas.toDataURL('image/png')");
    expect(dialog).toContain('<img src={shown.url}');
    expect(dialog).not.toMatch(/createObjectURL|revokeObjectURL/);
  });

  it('AC-DEL-02.20: không file nào của client vừa tạo URL của Blob vừa đưa vào ảnh (img, nền, poster)', () => {
    const src = path.join(clientDir, '..');
    const files = fs.readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) {
      const text = fs.readFileSync(path.join(src, f), 'utf8');
      if (text.includes('createObjectURL(')) expect(text, f).not.toMatch(/<img[\s>]|<image[\s>]|new Image\(|backgroundImage|poster=/);
    }
  });
});

describe('US-DEL-02: ZIP', () => {
  /** Đọc lại ZIP không nén: trả tên, dữ liệu, CRC đã ghi trong thư mục trung tâm. */
  async function readZip(blob: Blob) {
    const buf = Buffer.from(await blob.arrayBuffer());
    const eocd = buf.length - 22;
    expect(buf.readUInt32LE(eocd)).toBe(0x06054b50);
    const count = buf.readUInt16LE(eocd + 10);
    let p = buf.readUInt32LE(eocd + 16);
    const out: { name: string; data: Buffer; crc: number }[] = [];
    for (let i = 0; i < count; i++) {
      expect(buf.readUInt32LE(p)).toBe(0x02014b50);
      const crc = buf.readUInt32LE(p + 16);
      const size = buf.readUInt32LE(p + 20);
      const nameLen = buf.readUInt16LE(p + 28);
      const offset = buf.readUInt32LE(p + 42);
      const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
      const local = offset + 30 + buf.readUInt16LE(offset + 26);
      out.push({ name, data: buf.subarray(local, local + size), crc });
      p += 46 + nameLen;
    }
    return out;
  }

  it('AC-DEL-02.4: ZIP có đúng số ảnh, đúng tên, đúng nội dung và CRC', async () => {
    const a = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
    const b = new Uint8Array([9, 8, 7, 6, 5]);
    const out = await readZip(zip.buildZip([{ name: 'lich-giao-S1-20261019.png', data: a }, { name: 'lich-giao-S2-20261019.png', data: b }]));
    expect(out.map((e) => e.name)).toEqual(['lich-giao-S1-20261019.png', 'lich-giao-S2-20261019.png']);
    expect([...out[0].data]).toEqual([...a]);
    expect([...out[1].data]).toEqual([...b]);
    expect(out[0].crc).toBe(crc32(a));
    expect(out[1].crc).toBe(crc32(b));
  });

  it('AC-DEL-02.4: tên trùng được thêm -2; ZIP rỗng vẫn hợp lệ', async () => {
    const d = new Uint8Array([1]);
    const out = await readZip(zip.buildZip([{ name: 'x.png', data: d }, { name: 'x.png', data: d }]));
    expect(out.map((e) => e.name)).toEqual(['x.png', 'x-2.png']);
    expect(await readZip(zip.buildZip([]))).toEqual([]);
  });

  /** Đọc (ngày, giờ) DOS ở header cục bộ và thư mục trung tâm của tệp đầu tiên. */
  async function firstDosStamps(blob: Blob) {
    const buf = Buffer.from(await blob.arrayBuffer());
    const p = buf.readUInt32LE(buf.length - 22 + 16);
    const offset = buf.readUInt32LE(p + 42);
    return { local: { time: buf.readUInt16LE(offset + 10), date: buf.readUInt16LE(offset + 12) }, central: { time: buf.readUInt16LE(p + 12), date: buf.readUInt16LE(p + 14) } };
  }
  const decode = ({ date, time }: { date: number; time: number }) => ({
    year: (date >> 9) + 1980, month: (date >> 5) & 15, day: date & 31, hour: time >> 11, minute: (time >> 5) & 63, second: (time & 31) * 2,
  });

  it('AC-DEL-02.4: ngày giờ trong ZIP hợp lệ (không còn 1980-00-00), header cục bộ và thư mục trung tâm giống nhau', async () => {
    const at = { year: 2026, month: 11, day: 14, hour: 22, minute: 57, second: 9 };
    const s = await firstDosStamps(zip.buildZip([{ name: 'a.png', data: new Uint8Array([1]) }], at));
    expect(s.local).toEqual(s.central);
    // giây DOS làm tròn xuống số chẵn
    expect(decode(s.local)).toEqual({ year: 2026, month: 11, day: 14, hour: 22, minute: 57, second: 8 });
    // đáp án tính tay: (46 << 9) | (11 << 5) | 14 = 23918; (22 << 11) | (57 << 5) | 4 = 46884
    expect(zip.dosDateTime(at)).toEqual({ date: 23918, time: 46884 });
  });

  it('AC-DEL-02.4: không truyền thời điểm thì ghi mốc 01/01/1980 00:00 (tháng, ngày ≥ 1)', async () => {
    const s = await firstDosStamps(zip.buildZip([{ name: 'a.png', data: new Uint8Array([1]) }]));
    expect(decode(s.local)).toEqual({ year: 1980, month: 1, day: 1, hour: 0, minute: 0, second: 0 });
  });

  it('AC-DEL-02.4: giờ ghi vào ZIP theo múi giờ ứng dụng, không theo giờ máy', () => {
    // 14/11/2026 15:57:09 UTC = 22:57:09 tại Asia/Ho_Chi_Minh; 17:00 UTC = 00:00 ngày hôm sau
    expect(zip.zipTimeIn(new Date('2026-11-14T15:57:09Z'), 'Asia/Ho_Chi_Minh')).toEqual({ year: 2026, month: 11, day: 14, hour: 22, minute: 57, second: 9 });
    expect(zip.zipTimeIn(new Date('2026-11-14T17:00:00Z'), 'Asia/Ho_Chi_Minh')).toEqual({ year: 2026, month: 11, day: 15, hour: 0, minute: 0, second: 0 });
  });
});

describe('US-DEL-02 và AC-ALL-07.4: ràng buộc mã nguồn', () => {
  const code = (file: string) =>
    fs
      .readFileSync(path.join(clientDir, file), 'utf8')
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
  const newFiles = ['SnapshotDialog.tsx', 'snapshotCanvas.ts', 'snapshotModel.ts', 'snapshotGroups.ts', 'snapshotStore.ts', 'snapshotSent.ts', 'planTrips.ts', 'planExport.ts', 'zipStore.ts', 'downloadBlob.ts'];

  // Sửa 29/11/2026 (chủ dự án duyệt, như FE): AC-DEL-02.6 bỏ phần cấm "Đã gửi"/localStorage; localStorage CHỈ được đụng ở snapshotStore.ts (AC-DEL-02.9).
  it('AC-DEL-02.6, AC-DEL-02.9: localStorage chỉ ở snapshotStore.ts; không sessionStorage/indexedDB, không gửi email, không gọi API ghi', () => {
    for (const f of newFiles) {
      const text = code(f);
      expect(text, f).not.toMatch(/sessionStorage|indexedDB/);
      if (f !== 'snapshotStore.ts') expect(text, f).not.toMatch(/localStorage/);
      expect(text, f).not.toMatch(/mailto:|apiRequest\(|\bfetch\(/);
    }
    // hộp thoại chỉ đọc tuần đã lưu (GET); hàm ghi DUY NHẤT là lưu ảnh vào folder server (AC-DEL-02.11, sửa 29/11/2026), không ghi kế hoạch
    expect(code('SnapshotDialog.tsx')).not.toMatch(/saveWeek|'PUT'|'POST'/);
    // mọi chỗ đụng storage trong snapshotStore.ts nằm trong try/catch: đếm try ≥ số lần gọi getItem/setItem/localStorage
    const st = code('snapshotStore.ts');
    const touches = (st.match(/\.getItem\(|\.setItem\(|window\.localStorage/g) ?? []).length;
    expect((st.match(/\btry \{/g) ?? []).length).toBeGreaterThanOrEqual(touches - 1); // readAll/readNotes gói getItem + parse trong một try
  });

  it('AC-DEL-02.9: chụp xong tự tick "Đã gửi", nút Chụp khóa khi đã gửi, chặn lưu thì báo storageBlocked; nhật ký tuần có ô bỏ tick', () => {
    const dialog = code('SnapshotDialog.tsx');
    expect(dialog).toMatch(/const saved = markSent\(storage, snapScope, rows, now\)/);
    expect(dialog).toContain('storageBlocked');
    expect(dialog).toMatch(/disabled=\{locked \|\| busy/); // nút Chụp
    expect(dialog).toContain('logOfWeek(storage, weekStart)');
    expect(dialog).toContain('unmarkSent(storage, sc)');
    expect(code('DeliveryPlanPage.tsx')).toContain('sentCountOfWeek(browserStorage(), week.weekStart)');
  });

  it('AC-DEL-02.10: nút có icon lucide (Camera, Copy, Download); canvas có chú giải, HÔM NAY, Chủ nhật, khối NCC, KHÔNG vẽ trạng thái chuyến', () => {
    const dialog = code('SnapshotDialog.tsx');
    expect(dialog).toContain("import { Camera, Copy, Download } from 'lucide-react'");
    for (const icon of ['<Camera', '<Copy', '<Download']) expect(dialog).toContain(icon);
    const canvas = code('snapshotCanvas.ts');
    for (const label of ['labels.factoryLegend', 'labels.supplierLegend', 'labels.today', 'labels.unit', 'labels.footer', 'labels.trips(day.trips)', 'b.shortName']) expect(canvas).toContain(label);
    expect(canvas).not.toMatch(/status|received|short\b|statusText/);
    expect(code('snapshotModel.ts')).not.toMatch(/\.status|\.received|\.note\b/);
  });

  it('AC-DEL-02.12: ngày không có chuyến (cả Chủ nhật) để trống: canvas không còn nhãn trống, i18n bỏ hai khóa; khối NCC và số chuyến theo snapshotLayout', () => {
    const canvas = code('snapshotCanvas.ts');
    expect(canvas).not.toMatch(/emptyDay|labels\.sunday|sundayInk|italic/);
    expect(canvas).toContain('const layout = snapshotLayout(model)');
    expect(canvas).toMatch(/if \(layout\.supplierBlocks\) \{[\s\S]*?roundRect\(ctx, x \+ 8, y, CW - 16, BLOCK_H, 6\)/);
    // Số chuyến theo layout.tripCount qua snapshotDaySummary (AC-DEL-02.13)
    expect(canvas).toMatch(/if \(summary\.tripCount\) \{[\s\S]*?labels\.trips\(day\.trips\)/);
    const i18n = fs.readFileSync(path.join(clientDir, '../i18n/messages/deliveryPlans.ts'), 'utf8');
    expect(i18n).not.toMatch(/canvasEmptyDay|canvasSunday/);
    expect(code('SnapshotDialog.tsx')).not.toMatch(/canvasEmptyDay|canvasSunday/);
  });

  it('AC-DEL-02.13: canvas chỉ vẽ tổng tấn ngày khi snapshotDaySummary cho phép; tổng tuần ở đầu ảnh giữ nguyên', () => {
    const canvas = code('snapshotCanvas.ts');
    expect(canvas).toContain('const summary = snapshotDaySummary(layout, day)');
    expect(canvas).toMatch(/if \(summary\.tons\) \{[\s\S]*?labels\.tons\(day\.tons\)/);
    expect(canvas.match(/labels\.tons\(day\.tons\)/g)).toHaveLength(1); // không còn chỗ nào vẽ tổng tấn ngày ngoài nhánh trên
    expect(canvas).toContain('labels.total');
  });

  it('AC-DEL-02.7: ảnh chỉ vẽ sau khi phông chữ đã tải (document.fonts.ready) và nền trắng', () => {
    const canvas = code('snapshotCanvas.ts');
    expect(canvas).toContain('document.fonts.ready');
    expect(canvas).toContain('ctx.fillStyle = C.paper'); // nền trắng cố định (--snapshot-paper)
    const dialog = code('SnapshotDialog.tsx');
    expect(dialog.indexOf('waitForSnapshotFonts()')).toBeGreaterThan(-1);
    expect(dialog.indexOf('waitForSnapshotFonts()')).toBeLessThan(dialog.indexOf('drawSnapshot('));
  });

  it('AC-DEL-01.4: thư viện xlsx chỉ nạp khi bấm (import động) và cùng bản đã duyệt với server', () => {
    expect(code('planExport.ts')).toContain("await import('xlsx')");
    expect(code('planExport.ts')).not.toMatch(/^import .* from 'xlsx'/m);
    const dep = (p: string) => (JSON.parse(fs.readFileSync(path.resolve(__dirname, p), 'utf8')) as { dependencies: Record<string, string> }).dependencies.xlsx;
    expect(dep('../../../client/package.json')).toBe('https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz');
    expect(dep('../../../client/package.json')).toBe(dep('../../package.json'));
  });

  it('AC-DEL-01.3, AC-DEL-02.6: không thêm quyền mới, hai nút dùng dữ liệu của GET /delivery-plans (quyền xem)', () => {
    const page = code('DeliveryPlanPage.tsx');
    expect(page).not.toMatch(/delivery-plan\.export/);
    expect(code('SnapshotDialog.tsx')).toContain('getWeek(');
  });

  it('AC-DEL-02.11: "Lưu vào folder server" gọi đúng POST /delivery-plans/snapshots (multipart), chỉ khi tick; nhãn gửi đã làm sạch', () => {
    const dialog = code('SnapshotDialog.tsx');
    expect([...dialog.matchAll(/from '\.\/deliveryPlanApi'/g)]).toHaveLength(1);
    expect(dialog).toMatch(/import \{ getWeek, saveSnapshotImage, type PlanWeek \} from '\.\/deliveryPlanApi'/);
    expect(dialog).toMatch(/if \(saveToServer\) folder = \(await saveSnapshotImage\(\{ label: fileSafe\(g\.label\)/);
    expect(dialog).toContain('useState(false)'); // mặc định không tick
    const api = code('deliveryPlanApi.ts');
    expect(api).toContain("apiRequest<SavedSnapshot>('POST', '/delivery-plans/snapshots', { body: form })");
    expect(api).toContain("form.set('file', input.png, 'snapshot.png')");
  });
});
