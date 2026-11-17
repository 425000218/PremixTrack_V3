// Bản giả của cổng ERP (B3) cho test service và e2e: không gọi mạng. Bộ file ảo lấy từ dailySetWorkbooks (BR-30).
import { createHash } from 'node:crypto';
import { BadGatewayError } from '../../src/common/errors.js';
import type { ErpExportEntry } from '../../src/modules/import/domain/erpExports.js';
import type { ErpExportPort } from '../../src/modules/import/ports.js';
import { validSetFiles, type SetFile } from './dailySetWorkbooks.js';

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
  configured = true;
  reachable = true;
  /** ngày → file; ngày không có trong map = ERP trả danh sách rỗng. */
  byDate = new Map<string, FakeErpFile[]>();
  /** Ghi lại mọi lời gọi ra ngoài để test khẳng định "chưa gọi" (403, ngày sai). */
  calls: string[] = [];
  /** Sửa kết quả liệt kê (thêm loại lạ, lặp loại…). */
  editListing: ((list: ErpExportEntry[]) => ErpExportEntry[]) | null = null;
  failDownload: Error | null = null;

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
  async list(date: string) {
    this.calls.push(`list ${date}`);
    const files = this.byDate.get(date) ?? [];
    const list = files.map((f): ErpExportEntry => ({ type: f.type, fileName: f.fileName, size: f.content.byteLength, sha256: sha256Hex(f.content) }));
    return this.editListing ? this.editListing(list) : list;
  }
  async download(date: string, type: string, expected: { size: number; sha256: string }) {
    this.calls.push(`download ${date} ${type}`);
    if (this.failDownload) throw this.failDownload;
    const f = (this.byDate.get(date) ?? []).find((x) => x.type === type);
    if (!f) throw new BadGatewayError('ERP trả lỗi');
    if (sha256Hex(f.content) !== expected.sha256) throw new BadGatewayError('File từ ERP bị hỏng (mã SHA-256 không khớp)');
    return f.content;
  }
}
