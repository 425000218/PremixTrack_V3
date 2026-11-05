// Đọc header `Authorization: Basic <base64(user:pass)>` (RFC 7617) cho trang /api/docs. Hàm thuần, không import gì.
// Mật khẩu có thể chứa dấu ':' nên chỉ tách ở dấu ':' ĐẦU TIÊN (tên đăng nhập không chứa ':').

export interface BasicCredentials {
  username: string;
  password: string;
}

const MAX_HEADER_LENGTH = 1024; // chặn header khổng lồ trước khi giải mã

/** null khi thiếu header, sai kiểu, base64 hỏng hoặc không có dấu ':'. */
export function parseBasicAuthorization(header: string | undefined): BasicCredentials | null {
  if (!header || header.length > MAX_HEADER_LENGTH) return null;
  const match = /^Basic +([A-Za-z0-9+/]+={0,2})$/i.exec(header.trim());
  if (!match) return null;
  const decoded = Buffer.from(match[1], 'base64').toString('utf8');
  const colon = decoded.indexOf(':');
  if (colon <= 0) return null;
  const username = decoded.slice(0, colon);
  const password = decoded.slice(colon + 1);
  return password.length > 0 ? { username, password } : null;
}

/** Đường dẫn thuộc trang tài liệu: /api/docs, /api/docs/*, /api/docs-json, /api/docs-yaml (Express không phân biệt hoa thường). */
export function isApiDocsPath(urlPath: string): boolean {
  const p = urlPath.toLowerCase();
  if (!p.startsWith('/api/docs')) return false;
  const next = p.charAt('/api/docs'.length);
  return next === '' || next === '/' || next === '-';
}
