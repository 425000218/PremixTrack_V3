import { defineConfig } from 'vitest/config';

// Hai nhóm test:
//   unit — chạy mặc định (`npm test`): domain chép từ FE, khung NestJS, test tĩnh trên file SQL (G1, G2, G3, G7, G10), e2e không cần DB.
//   db   — chỉ chạy bằng `npm run test:db` khi DB PremixTrack_V3 đã tạo (chủ dự án duyệt); ghi dữ liệu luôn trong transaction rồi hoàn tác (G8).
export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30000,
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['tests/unit/**/*.test.ts', 'tests/e2e/**/*.test.ts'] },
      },
      {
        extends: true,
        test: { name: 'db', include: ['tests/db/**/*.test.ts'], fileParallelism: false },
      },
    ],
  },
});
