// Đọc cấu hình từ biến môi trường (server/.env qua @nestjs/config). Không có giá trị mặc định cho bí mật:
// thiếu DB_HOST / DB_USER / DB_PASSWORD thì coi như chưa cấu hình CSDL (health báo NOT_RUN), không đoán.
import { DEFAULT_TIME_ZONE, isValidTimeZone } from '../common/time/today.js';

/** DB của bản cũ, không bao giờ được chạy lên từ bản 3 (CLAUDE.md, .agent/rules.md). */
export const FORBIDDEN_DATABASES = ['PremixTrackDB', 'PremixTrack_DB'] as const;

export interface DatabaseConfig {
  configured: boolean;
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  encrypt: boolean;
  trustServerCertificate: boolean;
  connectTimeoutMs: number;
}

export interface AuthConfig {
  /** JWT_SECRET (≥ 32 ký tự). null = chưa đặt: máy dev/test sinh khóa ngẫu nhiên mỗi lần chạy; production từ chối khởi động. */
  jwtSecret: string | null;
  /** JWT_EXPIRES_IN (vd 15m, 30m, 3600) đổi ra giây; mặc định 15 phút (Q-012 Hybrid, 01/11/2026; trước đó 8 giờ, chốt 16/10/2026). */
  tokenTtlSeconds: number;
  /** REFRESH_TOKEN_TTL_DAYS: refresh token sống bao nhiêu ngày; mặc định 7 (Q-012). */
  refreshTokenTtlDays: number;
  /** COOKIE_SECURE: cờ Secure của cookie refresh. Mặc định bật khi NODE_ENV=production, tắt ở dev (http, Vite proxy cùng origin). */
  cookieSecure: boolean;
}

/** Cấu hình một client ERP (một nguồn). baseUrl, apiKey = null khi chưa cấu hình. */
export interface ErpClientConfig {
  /** Mã nguồn: [a-z0-9_-]{1,32}; nguồn từ ERP_BASE_URL/ERP_API_KEY có mã 'default'. */
  id: string;
  /** Nhãn hiển thị. */
  label: string;
  /** URL gốc đã chuẩn hóa (http/https, không user:pass, không query/hash, không dấu / cuối); null = chưa cấu hình hoặc sai dạng. */
  baseUrl: string | null;
  /** Khóa X-API-Key; chỉ ở server, không bao giờ ra phản hồi, log, nhật ký. null = chưa đặt. */
  apiKey: string | null;
  /** Cloudflare Access Service Token (B3c, AC-SUP-04.32): chỉ khi URL https; gửi ở mọi lời gọi tới nguồn này và KHÔNG tới nguồn khác. */
  cfAccess?: CfAccessConfig;
  timeoutMs: number;
}

/** Client ID và Client Secret của Cloudflare Access Service Token. Bí mật: không bao giờ ra phản hồi, log, nhật ký. */
export interface CfAccessConfig {
  clientId: string;
  clientSecret: string;
}

/** Một nguồn ERP hợp lệ (đã qua kiểm cấu hình AC-SUP-04.24). */
export interface ErpSourceConfig {
  id: string;
  label: string;
  baseUrl: string;
  apiKey: string;
  cfAccess?: CfAccessConfig;
}

/** Nguồn bị bỏ khi đọc cấu hình: chỉ mã nguồn và lý do (KHÔNG có giá trị biến), để ghi log (AC-SUP-04.32). */
export interface ErpSourceIssue {
  id: string;
  reason: string;
}

/** Danh sách nguồn ERP: nguồn đầu tiên là nguồn mặc định. Rỗng = chưa cấu hình (503). */
export interface ErpConfig {
  sources: ErpSourceConfig[];
  timeoutMs: number;
  /** ERP_WRITE_SOURCE: mã MỘT nguồn được phép ghi (Q-116). null = chưa đặt; trống hoặc không khớp nguồn nào thì từ chối ghi, không tự chọn nguồn đầu. */
  writeSourceId: string | null;
}

export const MAX_ERP_SOURCES = 5;
const ERP_SOURCE_ID_RE = /^[a-z0-9_-]{1,32}$/;

export const DEFAULT_ERP_TIMEOUT_MS = 15000;

/** ERP_BASE_URL: chỉ http(s), không user:pass, không query/hash (chống SSRF, AC-SUP-04.10). Sai → null, không ném lỗi để server vẫn chạy. */
export function normalizeErpBaseUrl(raw: string | undefined): string | null {
  const v = raw?.trim() ?? '';
  if (v === '') return null;
  try {
    const u = new URL(v);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username !== '' || u.password !== '' || u.search !== '' || u.hash !== '') return null;
    return u.origin + u.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/**
 * Đọc nguồn ERP từ .env (AC-SUP-04.24, .32): ERP_SOURCES=id1,id2 (tối đa 5) và với mỗi id: ERP_SOURCE_<ID>_LABEL, _URL, _KEY, tùy chọn
 * _CF_ACCESS_ID + _CF_ACCESS_SECRET (<ID> viết hoa, '-' thành '_'). Tương thích ngược: ERP_BASE_URL + ERP_API_KEY hợp lệ thành nguồn 'default'
 * đứng đầu (trừ khi ERP_SOURCES đã có id 'default'; nguồn này chưa có token). Nguồn thiếu URL/khóa, URL sai dạng, id sai dạng hoặc trùng,
 * token thiếu một biến hoặc URL không phải https bị BỎ (không ném lỗi để server vẫn chạy) và trả kèm lý do (KHÔNG có giá trị biến). Hàm thuần.
 */
export function parseErpSourcesDetailed(env: Env): { sources: ErpSourceConfig[]; issues: ErpSourceIssue[] } {
  const out: ErpSourceConfig[] = [];
  const issues: ErpSourceIssue[] = [];
  const seen = new Set<string>();
  for (const raw of (env.ERP_SOURCES ?? '').split(',')) {
    const id = raw.trim().toLowerCase();
    if (!ERP_SOURCE_ID_RE.test(id) || seen.has(id)) continue;
    const key = id.toUpperCase().replace(/-/g, '_');
    const baseUrl = normalizeErpBaseUrl(env[`ERP_SOURCE_${key}_URL`]);
    const apiKey = env[`ERP_SOURCE_${key}_KEY`]?.trim() || null;
    const cfId = env[`ERP_SOURCE_${key}_CF_ACCESS_ID`]?.trim() || null;
    const cfSecret = env[`ERP_SOURCE_${key}_CF_ACCESS_SECRET`]?.trim() || null;
    if ((cfId === null) !== (cfSecret === null)) {
      issues.push({ id, reason: cfId === null ? 'thiếu CF_ACCESS_ID (phải có đủ cả CF_ACCESS_ID và CF_ACCESS_SECRET)' : 'thiếu CF_ACCESS_SECRET (phải có đủ cả CF_ACCESS_ID và CF_ACCESS_SECRET)' });
      continue;
    }
    if (baseUrl === null) {
      issues.push({ id, reason: 'thiếu URL hợp lệ' });
      continue;
    }
    if (apiKey === null) {
      issues.push({ id, reason: 'thiếu khóa' });
      continue;
    }
    if (cfId !== null && cfSecret !== null && !baseUrl.startsWith('https://')) {
      issues.push({ id, reason: 'token Cloudflare Access chỉ gửi qua https' });
      continue;
    }
    seen.add(id);
    out.push({
      id,
      label: env[`ERP_SOURCE_${key}_LABEL`]?.trim() || id,
      baseUrl,
      apiKey,
      ...(cfId !== null && cfSecret !== null ? { cfAccess: { clientId: cfId, clientSecret: cfSecret } } : {}),
    });
  }
  const legacyKey = env.ERP_API_KEY?.trim() || null;
  const legacyUrl = normalizeErpBaseUrl(env.ERP_BASE_URL);
  if (legacyKey !== null && legacyUrl !== null && !seen.has('default')) {
    out.unshift({ id: 'default', label: env.ERP_LABEL?.trim() || 'ERP', baseUrl: legacyUrl, apiKey: legacyKey });
  }
  return { sources: out.slice(0, MAX_ERP_SOURCES), issues };
}

export function parseErpSources(env: Env): ErpSourceConfig[] {
  return parseErpSourcesDetailed(env).sources;
}

function erpOf(env: Env): ErpConfig {
  return { sources: parseErpSources(env), timeoutMs: intOf(env, 'ERP_TIMEOUT_MS', DEFAULT_ERP_TIMEOUT_MS), writeSourceId: env.ERP_WRITE_SOURCE?.trim().toLowerCase() || null };
}

/** Nguồn bị bỏ + ERP_WRITE_SOURCE không khớp nguồn hợp lệ nào (Q-116): chỉ báo ở log lúc khởi động, không ghi giá trị biến; server vẫn chạy và từ chối ghi. */
function erpIssuesOf(env: Env): ErpSourceIssue[] {
  const { sources, issues } = parseErpSourcesDetailed(env);
  const writeSourceId = env.ERP_WRITE_SOURCE?.trim().toLowerCase() || null;
  if (writeSourceId === null || sources.some((s) => s.id === writeSourceId)) return issues;
  return [...issues, { id: 'ERP_WRITE_SOURCE', reason: 'không khớp nguồn ERP hợp lệ nào, V3 từ chối ghi sang ERP' }];
}

export interface AppConfig {
  port: number;
  /** TRUST_PROXY: số lớp reverse proxy đứng trước server (0 = không có, mặc định). >0 thì req.ip lấy từ X-Forwarded-For (RS-03). */
  trustProxyHops: number;
  nodeEnv: string;
  timeZone: string;
  database: DatabaseConfig;
  auth: AuthConfig;
  /** IMPORT_RAW_DIR: thư mục lưu file gốc của lần nạp (F03, plan TASK-B04 F9); tương đối thì tính từ thư mục chạy server. */
  importRawDir: string;
  /** Kết nối ERP giả lập MOCK_SV (B3, AC-SUP-04.8 → .15). baseUrl, apiKey = null khi chưa cấu hình hoặc ERP_BASE_URL sai dạng. */
  erp: ErpConfig;
  /** Nguồn ERP bị bỏ khi đọc cấu hình (mã nguồn + lý do, không giá trị): server ghi log lúc khởi động. */
  erpIssues: ErpSourceIssue[];
  /** WEB_DIST_DIR: thư mục giao diện đã build (client/dist) để chính server phục vụ; null = không phục vụ (dev, test). Tương đối thì tính từ thư mục chạy server. */
  webDistDir: string | null;
  /**
   * SNAPSHOT_EXPORT_DIR: thư mục gốc lưu ảnh "Chụp lịch" ở máy chủ (AC-DEL-02.11, như EXPORT_DIR của bản FE); null = TẮT (mặc định),
   * POST /delivery-plans/snapshots trả 409. Tương đối thì tính từ thư mục chạy server.
   */
  snapshotExportDir: string | null;
  /**
   * POSITION_CACHE_TTL_MS: thời gian giữ kết quả tính vị thế trong bộ nhớ (ms), mặc định 60000; 0 = tắt cache. Mọi request ghi
   * (POST/PUT/PATCH/DELETE) đều xóa cache nên TTL chỉ chặn trên độ cũ khi dữ liệu đổi ngoài ứng dụng (chạy SQL tay).
   */
  positionCacheTtlMs: number;
}

export const DEFAULT_POSITION_CACHE_TTL_MS = 60_000;
export const DEFAULT_IMPORT_RAW_DIR = 'storage/imports';

/** Độ dài tối thiểu của JWT_SECRET (HS256 cần khóa ít nhất 256 bit). */
export const MIN_JWT_SECRET_LENGTH = 32;
export const DEFAULT_JWT_EXPIRES_IN = '15m';
export const DEFAULT_REFRESH_TOKEN_TTL_DAYS = 7;

const DURATION_UNIT_SECONDS: Readonly<Record<string, number>> = { s: 1, m: 60, h: 3600, d: 86400 };

/** "8h" → 28800, "30m" → 1800, "3600" (không đơn vị = giây) → 3600. Sai dạng hoặc ≤ 0 → null. */
export function parseDurationSeconds(raw: string): number | null {
  const m = /^(\d+)\s*([smhd]?)$/i.exec(raw.trim());
  if (!m) return null;
  const seconds = Number(m[1]) * DURATION_UNIT_SECONDS[(m[2] || 's').toLowerCase()];
  return seconds > 0 ? seconds : null;
}

function authOf(env: Env, nodeEnv: string): AuthConfig {
  const secret = env.JWT_SECRET ?? '';
  if (secret === '' && nodeEnv === 'production') throw new Error('Thiếu JWT_SECRET (bắt buộc khi NODE_ENV=production)');
  if (secret !== '' && secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET phải có ít nhất ${MIN_JWT_SECRET_LENGTH} ký tự`);
  }
  const expiresIn = env.JWT_EXPIRES_IN?.trim() || DEFAULT_JWT_EXPIRES_IN;
  const tokenTtlSeconds = parseDurationSeconds(expiresIn);
  if (tokenTtlSeconds === null) throw new Error(`JWT_EXPIRES_IN không hợp lệ: ${expiresIn} (ví dụ 15m, 8h, 3600)`);
  return {
    jwtSecret: secret === '' ? null : secret,
    tokenTtlSeconds,
    refreshTokenTtlDays: intOf(env, 'REFRESH_TOKEN_TTL_DAYS', DEFAULT_REFRESH_TOKEN_TTL_DAYS),
    cookieSecure: boolOf(env, 'COOKIE_SECURE', nodeEnv === 'production'),
  };
}

type Env = Record<string, string | undefined>;

function intOf(env: Env, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`Biến môi trường ${key} phải là số nguyên dương`);
  return n;
}

/** Số nguyên ≥ 0 (cho phép 0 = tắt). */
function nonNegativeIntOf(env: Env, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`Biến môi trường ${key} phải là số nguyên ≥ 0`);
  return n;
}

function boolOf(env: Env, key: string, fallback: boolean): boolean {
  const raw = env[key]?.trim().toLowerCase();
  if (!raw) return fallback;
  if (raw === 'true' || raw === '1') return true;
  if (raw === 'false' || raw === '0') return false;
  throw new Error(`Biến môi trường ${key} phải là true hoặc false`);
}

/** Hàm thuần: nhận env, trả cấu hình đã kiểm. Ném lỗi khi giá trị sai để server không chạy với cấu hình hỏng. */
export function loadConfig(env: Env): AppConfig {
  const timeZone = env.APP_TIMEZONE?.trim() || DEFAULT_TIME_ZONE;
  if (!isValidTimeZone(timeZone)) throw new Error(`APP_TIMEZONE không hợp lệ: ${timeZone}`);

  const name = env.DB_NAME?.trim() || 'PremixTrack_V3';
  if ((FORBIDDEN_DATABASES as readonly string[]).some((db) => db.toLowerCase() === name.toLowerCase())) {
    throw new Error(`DB_NAME=${name} là database của bản cũ; bản 3 chỉ dùng PremixTrack_V3`);
  }
  const host = env.DB_HOST?.trim() ?? '';
  const user = env.DB_USER?.trim() ?? '';
  const password = env.DB_PASSWORD ?? '';

  const nodeEnv = env.NODE_ENV?.trim() || 'development';

  return {
    port: intOf(env, 'PORT', 3000),
    trustProxyHops: intOf(env, 'TRUST_PROXY', 0),
    nodeEnv,
    timeZone,
    auth: authOf(env, nodeEnv),
    importRawDir: env.IMPORT_RAW_DIR?.trim() || DEFAULT_IMPORT_RAW_DIR,
    erp: erpOf(env),
    erpIssues: erpIssuesOf(env),
    webDistDir: env.WEB_DIST_DIR?.trim() || null,
    snapshotExportDir: env.SNAPSHOT_EXPORT_DIR?.trim() || null,
    positionCacheTtlMs: nonNegativeIntOf(env, 'POSITION_CACHE_TTL_MS', DEFAULT_POSITION_CACHE_TTL_MS),
    database: {
      configured: host !== '' && user !== '' && password !== '',
      host,
      port: intOf(env, 'DB_PORT', 1433),
      name,
      user,
      password,
      encrypt: boolOf(env, 'DB_ENCRYPT', false),
      trustServerCertificate: boolOf(env, 'DB_TRUST_SERVER_CERTIFICATE', true),
      connectTimeoutMs: intOf(env, 'DB_CONNECT_TIMEOUT_MS', 5000),
    },
  };
}

/** Khóa dùng với ConfigService.get<AppConfig>(APP_CONFIG). */
export const APP_CONFIG = 'app';
