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

export interface AppConfig {
  port: number;
  nodeEnv: string;
  timeZone: string;
  database: DatabaseConfig;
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

  return {
    port: intOf(env, 'PORT', 3000),
    nodeEnv: env.NODE_ENV?.trim() || 'development',
    timeZone,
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
