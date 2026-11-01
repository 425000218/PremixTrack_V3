# Kế hoạch xây dựng lại PremixTrack theo khung giảng viên (bản 3)

Ngày lập: 15/10/2026 · Người lập: agent (Claude Code), chủ dự án duyệt
Trạng thái: `APPROVED` 15/10/2026 (tên thư mục, tên DB) — bước 0 làm ở phiên mới trong `C:\PremixTrack_V3`.

## 1. Quyết định đã chốt (15/10/2026)

| # | Quyết định | Ghi chú |
|---|---|---|
| K1 | Làm **repo và thư mục mới hoàn toàn**, không sửa dần `Premix_GE` | `Premix_GE` giữ nguyên làm bản tham khảo, không xóa |
| K2 | **Claude Code viết code**, chủ dự án duyệt từng task | Mỗi task một phiên, có plan và kiểm AC |
| K3 | **Giữ nguyên tên bảng, tên cột của PremixTrack-FE** | Đóng các mục S1, S2 của `RA-SOAT-DB-DU-AN-MOI.md` ngay từ đầu |
| K4 | Công nghệ theo `DANH-SACH-CONG-NGHE-XIN-DUYET.md` (NestJS, SQL Server compat 150, TypeORM gọi stored procedure, React 19 + Tailwind 4) | Mục chờ thầy duyệt giữ nguyên trạng thái chờ |
| K5 | Căn cứ nghiệp vụ: `DAC-TA-NGHIEP-VU-PREMIXTRACK.md` bản 1.2 + `docs/domain/business-rules.md` của FE | Không thêm chức năng ngoài đặc tả (không có JRP, gom chuyến) |

## 2. Chờ chủ dự án chốt trước bước 0

| # | Việc | Đề xuất |
|---|---|---|
| C1 | Tên thư mục | **Đã duyệt 15/10/2026:** `C:\PremixTrack_V3` |
| C2 | Tên database | **Đã duyệt 15/10/2026:** `PremixTrack_V3` (khác `PremixTrack_DB` của GE và `PremixTrackDB` của bản deploy cũ); lệnh tạo DB, login vẫn do chủ dự án chạy hoặc duyệt từng lần |
| C3 | Tạo repo GitHub mới (riêng tư), nhánh làm việc `dev`, chưa deploy | Chủ dự án tạo repo, agent chỉ `git init` cục bộ |
| C4 | Tiền tố stored procedure | `usp_<Module>_<HànhĐộng>` (mục V1: `sp_` khiến SQL Server tìm trong `master` trước); sửa GV-03 trong đặc tả cho khớp |
| C5 | Có chép phần khung (không phải nghiệp vụ) từ `Premix_GE` không | Có, chọn lọc sau khi review: `ProcedureService`, Interceptor gói phản hồi, Exception Filter, cấu hình Swagger, client Tailwind. **Không** chép module nghiệp vụ, SP, schema, seed |

## 3. Lấy gì từ đâu

| Thành phần | Nguồn | Cách đem sang |
|---|---|---|
| Schema 23 bảng, 61 CHECK, 52 FK, 17 UNIQUE | FE `database/lean/PremixTrack_Lean_Schema.sql` + ERD | Chép nguyên, áp đủ Phụ lục A (mục 4–13): `sys_Audit_Log`, 4 cột `cfg_System`, `dim_Factory_Material.IsActive`, compat 150, đổi tên DB; tách seed vai trò, quyền ra file riêng |
| 35 hàm nghiệp vụ thuần | FE `server/src/modules/*/domain/` | Chép vào `src/modules/<module>/domain/`; chỉ đổi đường dẫn import `core/errors` |
| 91 file test (khoảng 868 test) | FE `server/tests/` | Chép phần test domain trước, phải **xanh** trước khi viết SP của module đó; test API, test DB viết lại theo NestJS |
| Câu SQL của từng repository | FE `server/src/modules/*/infrastructure/` (khoảng 102 câu) | Dịch thành stored procedure, mỗi thao tác một file; SP chỉ trả dữ liệu thô |
| Bộ đọc Excel 7 loại file | FE `import/domain/*.ts` + phần đọc file | Chép; quyết định `xlsx` hay `exceljs` theo câu trả lời R1 của thầy |
| Đặc tả, BR, quyền, FEATURE | FE `docs/` + file đặc tả 1.2 | Chép, sửa phần stack; viết thêm User Story, AC Given-When-Then, I-P-O, `SRS.md` (GV-15) |
| Quy trình agent | FE `AGENTS.md`, `.agent/rules.md`, `.claude/skills/` (3 skill) | Chép, sửa lệnh và stack; thêm luật riêng ở mục 5 |
| Giao diện | FE `src/features/` (React, Tailwind, VI/EN, sáng/tối) | Chép theo từng màn hình, đổi lớp gọi API sang `/api/v1` và gói `{ success, data, meta }`; thêm bảng phân trang dùng chung (GV-08) |
| Cấu hình deploy | `Premix_GE/CLAUDE.md` mục 6 | Làm ở bước cuối, task riêng |

## 4. Lộ trình (đóng băng code 09/11/2026)

Theo thứ tự E.3 của đặc tả; mỗi bước là một task, một phiên.

| Tuần | Ngày | Bước (E.3) | Kết quả chạy được |
|---|---|---|---|
| 1 | 16–19/10 | 0 Khung NestJS + client, baseline CSDL, seed, test DB trong transaction; chép toàn bộ domain + test domain | `GET /api/v1/health`; `npm test` xanh với test domain của FE |
| | | 1 F01a Đăng nhập, xem mình, đổi mật khẩu | Đăng nhập được, Guard đọc quyền từ DB mỗi request (A6) |
| 2 | 20–26/10 | 2 F01b Tài khoản + audit · 3 F02a Danh mục · 4 F03a Nạp Master · 5 F03b Bộ 5 file + Forecast · 5a Cập nhật ma trận quyền và BR theo `USER-STORIES.md` 1.1 (làm trước F04, F05; việc đăng nhập Hybrid hoãn sau bước này) | Có dữ liệu ngày chốt từ bộ mock đã duyệt |
| 3 | 27/10–02/11 | 6 F04a Vị thế · 7 F05 Bảng điều khiển · 8 F06 Khóa hàng · 9 F02b Cấu hình, ngưỡng · 10 F07 Kế hoạch giao | Số trên màn hình khớp bản FE với cùng dữ liệu |
| 4 | 03–09/11 | 11 F08 Đề nghị mua · 12 F04b Sửa nhu cầu, PO trễ, cờ BR-49 → 51, BR-48 · 13 F04c Dự phóng, đề xuất lịch giao · 14 F01c Phân quyền động + nhật ký | Đủ chức năng của bản FE |
| | 01–09/11 | Task phụ `feat/auth-refresh-token` (US-ALL-03, Q-012 Hybrid; 4 chặng: tài liệu, CSDL, API, giao diện; kế hoạch `docs/plans/TASK-AUTH-REFRESH-plan.md`) | Phiên giữ qua F5; access 15 phút tự refresh |
| Sau 09/11 | 10–25/11 | 15 F08b Danh sách cần mua (cắt nếu trễ) · deploy song song · báo cáo | |
| | 10–18/11 | Dự phòng debug, nghiệm thu, sửa lỗi (7 ngày làm việc); không thêm chức năng | Q-019: đề xuất do phiên điều phối chốt theo ủy quyền, 28/10/2026; chủ dự án đọc lại ở PR, sửa số nếu khác |
| | 19–21/11 | Deploy song song, báo cáo, slide | |
| | 22–24/11 | Đệm | Nộp 25/11 |

Trễ tiến độ: cắt từ cuối bảng (ưu tiên S, C trước), không bỏ test.

## 5. Chốt chặn rút ra từ đợt rà `Premix_GE`

Mỗi dòng là một kiểm tra phải có trong skill `verify-change` của dự án mới.

| # | Lỗi đã gặp ở GE | Chốt chặn |
|---|---|---|
| G1 | Tiếng Việt hỏng trong SP, seed (N1) | Script chạy SQL luôn `sqlcmd -f 65001`; test quét `sys.sql_modules` không có "á»", "áº", "Ã" |
| G2 | Schema mất CHECK, FK, đổi tên cột (S1–S8) | Test so số CHECK, FK, UNIQUE trên DB với baseline; đổi schema chỉ qua migration + ERD + quyết định |
| G3 | SQL tự tính công thức (`/ 30`, `× 30` ngày, `ISNULL(LeadTimeDays, 7)`) (T1, T8, M1) | SP chỉ trả dữ liệu thô; review grep các mẫu này trong `database/procedures/` |
| G4 | Domain tự viết lại, lệch BR (M2) | Domain chép từ FE kèm test; sửa domain phải có test mới bằng đáp án tính tay |
| G5 | Phạm vi nhà máy "không tìm thấy thì cho qua" (N5) | Mặc định từ chối; test API cho user khóa, user không có nhà máy |
| G6 | Thêm chức năng ngoài phạm vi (M1 JRP) | Mọi task đối chiếu mục 2.3 của đặc tả trước khi làm |
| G7 | Hai kiểu báo lỗi (`RAISERROR`, `THROW`) (V2) | Chỉ `THROW 50xxx`; Exception Filter đổi 50400/401/403/404/409 sang mã HTTP |
| G8 | Test là script `node` ghi thẳng DB | Test DB chạy trong transaction rồi hoàn tác, như `npm run test:db` của FE |
| G9 | "Hôm nay" theo UTC (T7) | Một hàm theo `APP_TIMEZONE`, truyền ngày từ app vào SP |
| G10 | Máy chủ là SQL Server 2022 (LXC 102: Developer trên Ubuntu 22.04), thầy yêu cầu 2019; mức 150 không chặn hết hàm mới | Grep `database/` không có hàm chỉ có ở 2022 (`GREATEST`, `LEAST`, `DATETRUNC`, `GENERATE_SERIES`, `IS DISTINCT FROM`, `JSON_OBJECT`, `DATE_BUCKET`…); nộp CSDL bằng script `.sql`, không nộp `.bak` |

## 6. Rủi ro còn treo

| Mã | Rủi ro | Ảnh hưởng nếu thầy trả lời khác |
|---|---|---|
| Q-N02 | Thầy yêu cầu công thức nằm trong SQL | Phải dịch 35 hàm domain sang T-SQL: phần lớn tuần 3–4 phải làm lại. Hỏi sớm trước bước 6 |
| Q-N04 | Gói phản hồi | Chỉ đổi Interceptor và lớp gọi API ở client |
| Q-N05 | Cách giữ phiên: Hybrid, **thầy đã chốt đúng phương án này** (chủ dự án báo 01/11/2026), rủi ro đóng | Không còn |
| R1 | `xlsx` có lỗ hổng | Đổi thư viện đọc Excel ở bước 4–5 |

## 7. Việc không làm trong kế hoạch này

- Không sửa, không xóa `Premix_GE`, không chạy gì trên `PremixTrack_DB` của GE hay `PremixTrackDB` của bản deploy cũ.
- Không phát triển tiếp PremixTrack-FE; FE chỉ đọc làm đáp án.
