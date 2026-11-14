// Header Content-Disposition cho file tải về có tên tiếng Việt (US-SUP-12). Header HTTP chỉ nhận ký tự Latin-1, nên:
// filename="<bản ASCII>" cho trình duyệt cũ + filename*=UTF-8''<mã hóa phần trăm> (RFC 6266, RFC 5987) cho tên đầy đủ.

/** Bỏ dấu tiếng Việt, thay ký tự ngoài ASCII in được và " \ bằng _. */
export function asciiFileName(fileName: string): string {
  const plain = fileName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  return plain.replace(/[^\x20-\x7e]|["\\]/g, '_') || 'file';
}

export function attachmentDisposition(fileName: string): string {
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${asciiFileName(fileName)}"; filename*=UTF-8''${encoded}`;
}
