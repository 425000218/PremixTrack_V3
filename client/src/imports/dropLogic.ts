// B1 (AC-SUP-04.5 → .7): phân loại file thả vào vùng nạp. Hàm thuần, không đụng DOM, để test được.
// Chỉ báo sớm cho người dùng; server vẫn kiểm đuôi, cỡ và nội dung (AC-SUP-04.2, 400/413).
export const MAX_DROP_BYTES = 20 * 1024 * 1024;

export type DropRejectReason = 'notXlsx' | 'tooLarge' | 'empty' | 'tooMany';

export interface DropRejection {
  name: string;
  reason: DropRejectReason;
}

export interface DropVerdict<T> {
  accepted: T[];
  rejected: DropRejection[];
}

interface FileLike {
  name: string;
  size: number;
}

/**
 * - Nhiều file thả vào ô chỉ nhận MỘT file (multiple = false): từ chối cả lượt, không lấy file đầu ngầm.
 * - Mỗi file: đuôi .xlsx (thư mục không có đuôi nên bị loại), không rỗng, ≤ 20 MB. File hợp lệ cùng lượt vẫn nhận.
 */
export function classifyDrop<T extends FileLike>(files: readonly T[], multiple: boolean): DropVerdict<T> {
  if (!multiple && files.length > 1) {
    return { accepted: [], rejected: files.map((f) => ({ name: f.name, reason: 'tooMany' as const })) };
  }
  const accepted: T[] = [];
  const rejected: DropRejection[] = [];
  for (const f of files) {
    if (!/\.xlsx$/i.test(f.name)) rejected.push({ name: f.name, reason: 'notXlsx' });
    else if (f.size === 0) rejected.push({ name: f.name, reason: 'empty' });
    else if (f.size > MAX_DROP_BYTES) rejected.push({ name: f.name, reason: 'tooLarge' });
    else accepted.push(f);
  }
  return { accepted, rejected };
}

/** Lượt kéo có mang file từ máy không (để bỏ qua kéo chữ, kéo phần tử trong trang). */
export function hasFiles(types: ArrayLike<string> | undefined): boolean {
  return Array.from(types ?? []).includes('Files');
}
