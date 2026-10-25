# PremixTrack (bản 3)

Ứng dụng web theo dõi tồn kho và đặt hàng nguyên liệu premix (đồ án tốt nghiệp). Bản 3 xây lại theo khung của giảng viên: **NestJS + TypeORM gọi stored procedure + SQL Server (mức tương thích 150) + React 19 + Tailwind 4**, Clean Architecture 3 lớp. Nghiệp vụ, schema và hàm domain lấy từ bản PremixTrack-FE.

## Cấu trúc

```
AGENTS.md, CLAUDE.md, .agent/rules.md   Quy trình cho agent (Claude Code, Antigravity)
.claude/skills/                          3 skill: implement-feature, change-database, verify-change (G1–G10)
.skill/                                  Khung bắt buộc của giảng viên (skill.md, Architechture.md — giữ nguyên tên)
docs/
  chuyen-giao/                           Đặc tả nghiệp vụ 1.2, kế hoạch xây lại, danh sách công nghệ xin duyệt
  domain/, features/                     Quy tắc BR-xx, quyền, đặc tả F01–F08 (chép từ FE)
  references/                            Tài liệu gốc của giảng viên (PDF 6 bước, Hướng dẫn Dự Án Web-APP)
  operations/local-development.md        Lệnh chạy, cách tạo CSDL
  tien-do.md, open-questions.md          Tiến độ, câu hỏi chưa chốt
database/
  schema/                                PremixTrack_V3_Schema.sql + ERD (baseline 24 bảng)
  seed/                                  cfg_System, vai trò, quyền
  procedures/<module>/                   Stored procedure usp_<Module>_<HànhĐộng> (GV-03)
  migrations/                            Thay đổi schema sau baseline (GV-04)
  scripts/                               run-sql.ps1 (sqlcmd -f 65001), tạo login ứng dụng
  baseline.json                          Số CHECK / FK / UNIQUE, danh sách cột để kiểm G2
server/                                  NestJS: src/common (gói phản hồi, lỗi, phân trang, giờ), src/database (TypeORM + ProcedureService),
                                         src/modules/<module>/{controllers,dto,services,domain,ports.ts,repositories}
client/                                  React 19 + Vite + Tailwind 4, gọi /api/v1
```

## Bắt đầu nhanh

```powershell
npm run install:all
copy server\.env.example server\.env
npm run build
npm test
npm run dev:server     # http://localhost:3000/api/v1/health, Swagger http://localhost:3000/api/docs
npm run dev:client     # http://localhost:5173
```

Cách tạo database `PremixTrack_V3` (chủ dự án duyệt, chủ dự án chạy): xem `docs/operations/local-development.md` mục 3. Tiến độ: `docs/tien-do.md`.
