// Gọi API nạp dữ liệu (F03). Trình duyệt chỉ gửi file (multipart), không đọc Excel (DEC-05): mọi kiểm tra ở server.
import { apiRequest } from '../api/client';

export interface RowIssue {
  sheet: string;
  row?: number;
  column?: string;
  message: string;
}

export interface MasterDataPreview {
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
  sheetRows: { plants: number; items: number; plantItems: number; vendors: number };
  errors: RowIssue[];
  canCommit: boolean;
  alreadyImported: { batchId: number; importedAt: string } | null;
}

export interface MasterEntityResult {
  inFile: number;
  inserted: number;
  updated: number;
  unchanged: number;
  reactivated: number;
  deactivated: number;
}

export interface ImportMasterDataResult {
  batchId: number;
  importDate: string;
  totalRows: number;
  counts: Record<'factories' | 'materials' | 'suppliers' | 'factoryMaterials', MasterEntityResult>;
}

function formOf(file: File): FormData {
  const form = new FormData();
  form.append('file', file);
  return form;
}

export async function previewMasterData(file: File): Promise<MasterDataPreview> {
  return (await apiRequest<MasterDataPreview>('POST', '/imports/master-data/preview', { body: formOf(file) })).data;
}

/** Gửi lại đúng file đã xem trước; server đọc, kiểm lại từ đầu (không dùng kết quả xem trước). */
export async function importMasterData(file: File): Promise<ImportMasterDataResult> {
  return (await apiRequest<ImportMasterDataResult>('POST', '/imports/master-data', { body: formOf(file) })).data;
}
