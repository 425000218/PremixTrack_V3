// B2 (AC-SUP-04.16, .18, .19, .22): quy tắc thuần cho thư mục ngày `<ddmmyy>` ở máy chủ. Không đọc đĩa, không import hạ tầng.
import { dailySetTypeFromFileName, type DailySetType } from './dailySet.js';

/** Số ngày mới nhất trả về ở danh sách (Q-099 c). */
export const MAX_FOLDER_DATES = 60;
/** Số mục tối đa được xét trong một thư mục ngày; còn lại bỏ qua (AC-SUP-04.19). */
export const MAX_FOLDER_ENTRIES = 20;
/** Cỡ tối đa của một file (như tải lên và ERP). */
export const MAX_FOLDER_FILE_BYTES = 20 * 1024 * 1024;

const FOLDER_RE = /^(\d{2})(\d{2})(\d{2})$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function validCalendar(y: number, m: number, d: number): boolean {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Tên thư mục `ddmmyy` → `YYYY-MM-DD` (năm 20yy); không phải ngày đúng lịch → null. Tên khác (ONHAND, _tmp, 1711, ...) → null. */
export function dateFromFolderName(name: string): string | null {
  const m = FOLDER_RE.exec(name);
  if (!m) return null;
  const [dd, mm, yy] = [Number(m[1]), Number(m[2]), 2000 + Number(m[3])];
  if (!validCalendar(yy, mm, dd)) return null;
  return `${yy}-${m[2]}-${m[1]}`;
}

/** `YYYY-MM-DD` → `ddmmyy`; sai dạng hoặc không đúng lịch → null. Server tự dựng tên thư mục, client không gửi tên. */
export function folderNameFromDate(date: string): string | null {
  const m = DATE_RE.exec(date);
  if (!m || !validCalendar(Number(m[1]), Number(m[2]), Number(m[3]))) return null;
  return `${m[3]}${m[2]}${m[1].slice(2)}`;
}

export type FolderIgnoreReason = 'subfolder' | 'symlink' | 'notXlsx' | 'tempFile' | 'unknownType' | 'tooLarge' | 'empty' | 'notExcel' | 'tooMany';

export interface FolderEntryInfo {
  name: string;
  isFile: boolean;
  isDirectory: boolean;
  isSymlink: boolean;
  size: number;
}

export type FolderEntryVerdict = { ok: true; type: DailySetType } | { ok: false; reason: FolderIgnoreReason };

/** Một mục trong thư mục ngày có được nhận không: chỉ file thường `.xlsx` ≤ 20 MB, không rỗng, tên nhận diện được loại. */
export function classifyFolderEntry(e: FolderEntryInfo): FolderEntryVerdict {
  if (e.isSymlink) return { ok: false, reason: 'symlink' };
  if (e.isDirectory) return { ok: false, reason: 'subfolder' };
  if (!e.isFile) return { ok: false, reason: 'notXlsx' };
  if (e.name.startsWith('~$')) return { ok: false, reason: 'tempFile' }; // file khóa của Excel
  if (!/\.xlsx$/i.test(e.name)) return { ok: false, reason: 'notXlsx' };
  const type = dailySetTypeFromFileName(e.name);
  if (type === null) return { ok: false, reason: 'unknownType' };
  if (e.size === 0) return { ok: false, reason: 'empty' };
  if (e.size > MAX_FOLDER_FILE_BYTES) return { ok: false, reason: 'tooLarge' };
  return { ok: true, type };
}
