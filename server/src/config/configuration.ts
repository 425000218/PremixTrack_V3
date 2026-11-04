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
  /** WEB_DIST_DIR: thư mục giao diện đã build (client/dist) để chính server phục vụ; null = không phục vụ (dev, test). Tương đối thì tính từ thư mục chạy server. */
  webDistDir: string | null;
}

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
    webDistDir: env.WEB_DIST_DIR?.trim() || null,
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
