// Nhận một file Excel tải lên (multipart, trường "file") cho các route nạp dữ liệu (F03, plan TASK-B04 F8).
// Lớp Controller dùng: multer giữ file trong bộ nhớ, giới hạn cỡ (quá cỡ → 413 PAYLOAD_TOO_LARGE qua Exception Filter);
// hàm ở đây kiểm thêm: có file, không rỗng, đuôi .xlsx, và NỘI DUNG đúng là file ZIP (xlsx là gói ZIP), để file đổi đuôi
// (vd .exe đặt tên .xlsx) bị từ chối trước khi tới bộ đọc Excel (skill.md mục 5: upload file độc hại).
import { FileInterceptor } from '@nestjs/platform-express';
import { ValidationError } from '../errors.js';

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** FileInterceptor cho đúng một file trong trường "file", giữ trong bộ nhớ (không ghi đĩa tạm). */
export const XlsxFileInterceptor = FileInterceptor('file', {
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 },
  // Tên file tiếng Việt: multer đọc tên theo UTF-8 thay vì latin1.
  defParamCharset: 'utf8',
});

/** Phần dùng tới của Express.Multer.File (khai riêng để không cần thêm gói @types/multer). */
export interface UploadedFileLike {
  originalname: string;
  size: number;
  buffer: Buffer;
}

export interface XlsxUpload {
  fileName: string;
  content: Uint8Array;
}

/** 4 byte đầu của mọi file ZIP có nội dung: "PK\x03\x04". */
export function hasZipSignature(content: Uint8Array): boolean {
  return content.length >= 4 && content[0] === 0x50 && content[1] === 0x4b && content[2] === 0x03 && content[3] === 0x04;
}

export function requireXlsxUpload(file: UploadedFileLike | undefined): XlsxUpload {
  const fail = (message: string): never => {
    throw new ValidationError(message, [{ field: 'file', message }]);
  };
  if (!file || file.size === 0) fail('Chưa chọn file');
  const f = file as UploadedFileLike;
  if (!/\.xlsx$/i.test(f.originalname)) fail('Chỉ nhận file .xlsx');
  if (!hasZipSignature(f.buffer)) fail('Nội dung không phải file Excel .xlsx');
  return { fileName: f.originalname, content: f.buffer };
}
