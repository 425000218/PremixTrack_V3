// Bản giả của cổng ERP (B3) cho test service và e2e: không gọi mạng. Bộ file ảo lấy từ dailySetWorkbooks (BR-30).
import { createHash } from 'node:crypto';
import { FailedDependencyError } from '../../src/common/errors.js';
import type { ErpCallRecord, ErpExportEntry } from '../../src/modules/import/domain/erpExports.js';
import { NotFoundError } from '../../src/common/errors.js';
import { dateFromFolderName, folderNameFromDate } from '../../src/modules/import/domain/dailyFolder.js';
import type { DailyFolderContent, DailyFolderFile, DailyFolderIgnored, DailyFolderPort, ErpExportPort, ErpSourcesPort } from '../../src/modules/import/ports.js';
import { validSetFiles, type SetFile } from './dailySetWorkbooks.js';
import type { DailySetType } from '../../src/modules/import/domain/dailySet.js';

/** Thứ tự khớp validSetFiles(): On Hand, Movement, PO Pending, PO receipt, Transfer. */
export const ERP_TYPES_IN_SET_ORDER = ['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER'] as const;

export const sha256Hex = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

export interface FakeErpFile {
  type: string;
  fileName: string;
  content: Uint8Array;
}

/** Bộ 5 file hợp lệ gắn loại ERP; `drop` bỏ bớt loại để thử trường hợp thiếu file. */
export function erpFilesFromSet(set: SetFile[] = validSetFiles(), drop: readonly string[] = []): FakeErpFile[] {
  return set.map((f, i) => ({ type: ERP_TYPES_IN_SET_ORDER[i], fileName: f.fileName, content: f.content })).filter((f) => !drop.includes(f.type));
}

export class FakeErp implements ErpExportPort {
  id = 'default';
  label = 'ERP';
  host = 'erp.test:4100';
  zeroTrust = false;
  configured = true;
  reachable = true;
  /** ngày → file; ngày không có trong map = ERP trả danh sách rỗng. */
  byDate = new Map<string, FakeErpFile[]>();
  /** Ghi lại mọi lời gọi ra ngoài để test khẳng định "chưa gọi" (403, ngày sai). */
  calls: string[] = [];
  /** Sửa kết quả liệt kê (thêm loại lạ, lặp loại…). */
  editListing: ((list: ErpExportEntry[]) => ErpExportEntry[]) | null = null;
  failDownload: Error | null = null;

  describe() {
    return { id: this.id, label: this.label, baseUrl: this.configured ? `http://${this.host}` : null, host: this.configured ? this.host : null, zeroTrust: this.zeroTrust };
  }
  isConfigured() {
    return this.configured;
  }
  hostLabel() {
    return this.configured ? 'erp.test:4100' : null;
  }
  async health() {
    this.calls.push('health');
    return this.reachable;
  }
  async list(date: string, trace?: ErpCallRecord[]) {
    this.calls.push(`list ${date}`);
    trace?.push({ method: 'GET', path: `/api/erp/v1/exports?date=${date}`, status: 200, ms: 3, size: 300, requestId: '00000000-0000-4000-8000-000000000001' });
    const files = this.byDate.get(date) ?? [];
    const list = files.map((f): ErpExportEntry => ({ type: f.type, fileName: f.fileName, size: f.content.byteLength, sha256: sha256Hex(f.content) }));
    return this.editListing ? this.editListing(list) : list;
  }
  async download(date: string, type: string, expected: { size: number; sha256: string }, trace?: ErpCallRecord[]) {
    this.calls.push(`download ${date} ${type}`);
    if (this.failDownload) throw this.failDownload;
    const f = (this.byDate.get(date) ?? []).find((x) => x.type === type);
    if (!f) throw new FailedDependencyError('ERP trả lỗi', 'ERP_BAD_RESPONSE');
    if (sha256Hex(f.content) !== expected.sha256) throw new FailedDependencyError('File từ ERP bị hỏng (mã SHA-256 không khớp)', 'ERP_BAD_RESPONSE');
    trace?.push({ method: 'GET', path: `/api/erp/v1/exports/file?date=${date}&type=${type}`, status: 200, ms: 5, size: f.content.byteLength, requestId: '00000000-0000-4000-8000-000000000002', sha256: sha256Hex(f.content) });
    return f.content;
  }
}

/** Danh sách nguồn ERP giả (B3b): chỉ nguồn `configured` được coi là có; nguồn đầu là mặc định. */
export class FakeErpSources implements ErpSourcesPort {
  constructor(public list: FakeErp[]) {}
  all() {
    return this.list.filter((s) => s.configured);
  }
  defaultId() {
    return this.all()[0]?.id ?? null;
  }
  find(id: string) {
    return this.all().find((s) => s.id === id) ?? null;
  }
}

/** Loại V3 theo thứ tự validSetFiles(). */
const SET_TYPES_IN_ORDER: DailySetType[] = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER'];

/** Bộ 5 file hợp lệ dạng file thư mục ngày; `drop` bỏ bớt loại. */
export function folderFilesFromSet(set: SetFile[] = validSetFiles(), drop: readonly DailySetType[] = []): DailyFolderFile[] {
  return set
    .map((f, i): DailyFolderFile => ({ type: SET_TYPES_IN_ORDER[i], fileName: f.fileName, size: f.content.byteLength, sha256: sha256Hex(f.content), content: f.content }))
    .filter((f) => !drop.includes(f.type));
}

/** Bản giả cổng thư mục ngày (B2): ghi lại mọi lần đọc để test khẳng định "chưa đọc đĩa" khi bị 403. */
export class FakeFolder implements DailyFolderPort {
  /** ngày YYYY-MM-DD → nội dung; ngày không có = 404. */
  byDate = new Map<string, DailyFolderContent>();
  calls: string[] = [];
  /** Lỗi hệ tệp giả (gốc không đọc được): ném ở cả listDates và read. */
  fail: Error | null = null;

  async listDates() {
    this.calls.push('listDates');
    if (this.fail) throw this.fail;
    return [...this.byDate.entries()]
      .map(([date, c]) => ({ date, folder: folderNameFromDate(date)!, fileCount: c.files.length }))
      .filter((d) => dateFromFolderName(d.folder) === d.date)
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }
  async read(date: string) {
    this.calls.push(`read ${date}`);
    if (this.fail) throw this.fail;
    const c = this.byDate.get(date);
    if (!c) throw new NotFoundError('Không có thư mục cho ngày này');
    return c;
  }
  set(date: string, files: DailyFolderFile[], ignored: DailyFolderIgnored[] = []) {
    this.byDate.set(date, { files, ignored });
  }
}
