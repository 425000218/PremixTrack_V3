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
interface Model {
  supplierCode: string;
  supplierName: string;
  factoryCode: string;
  days: { iso: string; weekday: number; tons: number; items: Record<string, unknown>[] }[];
  totalTons: number;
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
  buildSnapshotModel(saved: Trip[], days: string[], supplierCode: string, factory: string): Model | null;
  snapshotFileName(supplierCode: string, weekStart: string): string;
  snapshotZipName(weekStart: string): string;
  cleanNote(s: string): string;
  NOTE_MAX: number;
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

const DAYS = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'];
const TODAY = '2026-10-21'; // Thứ 4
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

  it('AC-DEL-02.2: chuyến đã lưu lấy từ dữ liệu server: không có ô nháp, số đã nhận là số server trả', () => {
    expect(saved).toHaveLength(4); // 2 + 1 + 1 chuyến
    expect(saved.every((t) => !t.unsaved && t.status !== 'draft')).toBe(true);
    expect(saved.find((t) => t.materialCode === 'NL-A' && t.day === 0)!.received).toBe(2);
  });

  it('AC-DEL-02.7: danh sách NCC chỉ gồm NCC có chuyến đã lưu; chọn nhà máy thì chỉ NCC có chuyến ở nhà máy đó', () => {
    expect(snap.snapshotSuppliers(saved, '').map((s) => s.code)).toEqual(['S1', 'S2']); // S3 không có chuyến
    expect(snap.snapshotSuppliers(saved, 'BD').map((s) => s.code)).toEqual(['S1']);
    expect(snap.snapshotFactories(saved)).toEqual(['BD', 'HG']);
    expect(snap.buildSnapshotModel(saved, DAYS, 'S3', '')).toBeNull();
    expect(snap.buildSnapshotModel(saved, DAYS, 'S2', 'BD')).toBeNull();
    expect(snap.snapshotSuppliers([], '')).toEqual([]);
  });

  it('AC-DEL-02.1: ảnh một NCC có 7 cột Thứ 2 → CN, mỗi chuyến đủ nhà máy, mã + tên NL, tấn, PO; mỗi cột có tổng tấn', () => {
    const m = snap.buildSnapshotModel(saved, DAYS, 'S1', '')!;
    expect(m.days.map((d) => d.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(m.days[0].items).toEqual([{ factoryCode: 'HG', materialCode: 'NL-A', materialName: 'Nguyên liệu A', tons: 2, poNumber: 'PO1' }]);
    // Thứ 4: BD trước HG; BD không PO
    expect(m.days[2].items.map((i) => [i.factoryCode, i.tons, i.poNumber])).toEqual([
      ['BD', 1, null],
      ['HG', 3.5, 'PO1'],
    ]);
    expect(m.days.map((d) => d.tons)).toEqual([2, 0, 4.5, 0, 0, 0, 0]); // 3,5 + 1 = 4,5
    expect(m.totalTons).toBe(6.5);
    expect(m.days[6].items).toEqual([]); // Chủ nhật trống → "Không giao"
  });

  it('AC-DEL-02.3: ảnh NCC X không chứa NCC khác, ghi chú dòng, đã nhận, còn thiếu; mục chỉ có 5 trường', () => {
    const m = snap.buildSnapshotModel(saved, DAYS, 'S1', '')!;
    const text = JSON.stringify(m);
    for (const forbidden of ['NCC Hai', 'S2', 'ghi chú nội bộ', 'XYZ', 'received', 'short', 'stock', 'note', 'status']) expect(text).not.toContain(forbidden);
    for (const d of m.days) for (const it of d.items) expect(Object.keys(it).sort()).toEqual(['factoryCode', 'materialCode', 'materialName', 'poNumber', 'tons']);
  });

  it('AC-DEL-02.1: chọn thêm một nhà máy thì ảnh chỉ có chuyến nhà máy đó', () => {
    const m = snap.buildSnapshotModel(saved, DAYS, 'S1', 'BD')!;
    expect(m.factoryCode).toBe('BD');
    expect(m.days.flatMap((d) => d.items.map((i) => i.factoryCode))).toEqual(['BD']);
    expect(m.totalTons).toBe(1);
  });

  it('AC-DEL-02.3: ghi chú người chụp cắt khoảng trắng và tối đa 200 ký tự', () => {
    expect(snap.NOTE_MAX).toBe(200);
    expect(snap.cleanNote('  gửi trước 9h  ')).toBe('gửi trước 9h');
    expect(snap.cleanNote('x'.repeat(250))).toHaveLength(200);
  });

  it('AC-DEL-02.4: tên file lich-giao-<mã NCC>-<yyyyMMdd>.png, ký tự lạ trong mã thành _', () => {
    expect(snap.snapshotFileName('S1', '2026-10-19')).toBe('lich-giao-S1-20261019.png');
    expect(snap.snapshotFileName('A/B C', '2026-10-19')).toBe('lich-giao-A_B_C-20261019.png');
    expect(snap.snapshotZipName('2026-10-19')).toBe('lich-giao-20261019.zip');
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
  const newFiles = ['SnapshotDialog.tsx', 'snapshotCanvas.ts', 'snapshotModel.ts', 'planTrips.ts', 'planExport.ts', 'zipStore.ts', 'downloadBlob.ts'];

  it('AC-DEL-02.6: không dùng localStorage/sessionStorage, không gửi email, không gọi API lưu ảnh', () => {
    for (const f of newFiles) {
      const text = code(f);
      expect(text, f).not.toMatch(/localStorage|sessionStorage|indexedDB/);
      expect(text, f).not.toMatch(/mailto:|apiRequest\(|\bfetch\(/);
    }
    // hộp thoại chỉ đọc tuần đã lưu (GET), không có hàm ghi nào ngoài tải file
    expect(code('SnapshotDialog.tsx')).not.toMatch(/saveWeek|'PUT'|'POST'/);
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
});
