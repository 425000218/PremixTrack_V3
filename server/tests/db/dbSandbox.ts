// Hạ tầng test CSDL (G8): kết nối PremixTrack_V3 bằng thông tin trong server/.env, mọi thao tác ghi chạy trong
// transaction rồi ROLLBACK — không để lại dữ liệu. Không bao giờ chạy lên PremixTrackDB, PremixTrack_DB.
//   DB_TEST_USER / DB_TEST_PASSWORD: login dùng cho test (cần đọc bảng, ghi trong transaction, VIEW DEFINITION);
//   không đặt thì dùng DB_USER / DB_PASSWORD. Login ứng dụng chỉ có EXECUTE nên phần đọc bảng sẽ báo thiếu quyền.
import { existsSync } from 'node:fs';
import path from 'node:path';
import sql, { type ConnectionPool, type Transaction } from 'mssql';
import { loadConfig } from '../../src/config/configuration.js';

const envFile = path.resolve(__dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig(process.env);
export const dbConfig = config.database;
export const testUser = process.env.DB_TEST_USER?.trim() || dbConfig.user;
const testPassword = process.env.DB_TEST_PASSWORD ?? dbConfig.password;

/** true khi đủ thông tin kết nối; describe.skipIf(!dbConfigured) để `npm run test:db` báo bỏ qua thay vì lỗi. */
export const dbConfigured = dbConfig.configured;

export async function connect(user = testUser, password = testPassword): Promise<ConnectionPool> {
  if (dbConfig.name !== 'PremixTrack_V3') throw new Error(`Test CSDL chỉ chạy trên PremixTrack_V3, không chạy trên ${dbConfig.name}`);
  return new sql.ConnectionPool({
    server: dbConfig.host,
    port: dbConfig.port,
    database: dbConfig.name,
    user,
    password,
    connectionTimeout: dbConfig.connectTimeoutMs,
    options: { encrypt: dbConfig.encrypt, trustServerCertificate: dbConfig.trustServerCertificate },
  }).connect();
}

/** Chạy `work` trong transaction và luôn ROLLBACK (kể cả khi work thành công). */
export async function withRollback<T>(pool: ConnectionPool, work: (tx: Transaction) => Promise<T>): Promise<T> {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    return await work(tx);
  } finally {
    await tx.rollback().catch(() => undefined);
  }
}
