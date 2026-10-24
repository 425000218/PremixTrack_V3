# Hướng dẫn làm việc trong PremixTrack (bản 3)

Ứng dụng web theo dõi tồn kho và đặt hàng nguyên liệu premix (đồ án tốt nghiệp). Bản 3 **xây lại theo khung bắt buộc của giảng viên**: NestJS + TypeORM gọi stored procedure + SQL Server (mức tương thích 150) + React 19 + Tailwind 4, Clean Architecture 3 lớp. Nghiệp vụ, schema, hàm domain lấy từ bản PremixTrack-FE (đáp án). Tiếng Việt cho tài liệu và trao đổi.

## Bắt đầu
- Đọc `docs/tien-do.md` (đang ở bước nào, việc chờ chủ dự án), `.agent/rules.md` và task được giao.
- Kế hoạch tổng và lộ trình: `docs/chuyen-giao/KE-HOACH-XAY-DUNG-LAI.md` (mục 4 lộ trình, mục 5 chốt chặn G1–G10).
- Chỉ triển khai phạm vi đã giao và đủ rõ. Mục `PROPOSED`, `NEEDS_CONFIRMATION` chưa phải yêu cầu chính thức.
- Trước mỗi task, đối chiếu mục 2.3 (non-goals) của đặc tả: không JRP, không gom chuyến, không chức năng ngoài đặc tả (G6).

## Bản đồ
- Đặc tả nghiệp vụ (bản 1.2, nguồn chính): `docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md` — Phụ lục A (CSDL), B (bẫy kỹ thuật), E (khung giảng viên, kiến trúc 3 lớp, thứ tự làm).
- Khung giảng viên: `.skill/skill.md`, `.skill/Architechture.md`; tài liệu gốc trong `docs/references/`.
- Công nghệ được phép: `docs/chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md`.
- Nghiệp vụ và quyền: `docs/domain/` (`business-rules.md` là nơi duy nhất ghi quy tắc `BR-xx`; BR-49 → BR-51, BR-48 ở mục 7.2b của đặc tả).
- Đặc tả chức năng: `docs/features/FEATURE-0x-*.md` (viết cho bản FE: phần "tầng", "middleware Express" đọc theo E.0).
- Schema chuẩn: `database/schema/PremixTrack_V3_Schema.sql` (+ ERD cùng thư mục); seed: `database/seed/`; stored procedure: `database/procedures/<module>/`.
- Lệnh chạy: `docs/operations/local-development.md`. Câu hỏi chưa chốt: `docs/open-questions.md`.
- Skill: `.claude/skills/` (`implement-feature`, `change-database`, `verify-change`).

## Kiến trúc (đặc tả E.0)
- Backend `server/` (NestJS): mỗi chức năng F01 → F08 là một module trong `server/src/modules/<module>/`, gồm:
  - Lớp 1 Controller: `controllers/`, `dto/` (route bằng decorator, DTO + class-validator, Guard quyền).
  - Lớp 2 Service: `services/` (mỗi use case một service), `domain/` (hàm thuần, chép từ FE), `ports.ts` (interface repository).
  - Lớp 3 Repository: `repositories/`, `infrastructure/` (gọi `EXEC dbo.usp_<Module>_<HànhĐộng>` qua `ProcedureService`, đọc Excel, JWT, bcrypt).
  - Hướng phụ thuộc: Controller → Service ← Repository. `domain/` chỉ import `domain/` khác và `src/common/errors.ts`.
- Dùng chung: `server/src/common/` (gói phản hồi, Exception Filter, log truy cập, phân trang, hàm "hôm nay", lỗi nghiệp vụ); `server/src/database/` (kết nối TypeORM, `ProcedureService`).
- Giao diện `client/` (React 19 + Vite + Tailwind 4), gọi API qua `/api/v1`.

## Đọc theo công việc
- Backend/API: task → feature → BR và quyền được link → đặc tả mục 5 (I-P-O) và E.2 (SP dự kiến) → code module mẫu.
- CSDL: feature hoặc BR → đặc tả mục 8 → file SQL → skill `change-database`.
- Frontend: feature → đặc tả mục 9 → API → quyền.

## Thực hiện
- Khảo sát source và test liên quan trước khi sửa; không đoán tên file.
- Ghi plan (`docs/plans/TASK-xxx-plan.md`) khi thay đổi nhiều thành phần, dữ liệu, quyền hoặc API.
- Dùng skill khi đúng trigger.
- Thiếu hoặc mâu thuẫn quan trọng: thêm `Q-xxx` vào `docs/open-questions.md`, dừng phần phụ thuộc, làm tiếp phần độc lập.
- Bản FE (`C:\Users\NamArg\antigravity\PremixTrack-FE`) và `C:\Premix_GE` **chỉ đọc**, không sửa.

## Lệnh đã xác minh (15/10/2026)
`server/`: `npm install`, `npm run build`, `npm test`, `npm run start:dev`. `client/`: `npm install`, `npm run build`, `npm run dev`. CSDL: `database/scripts/run-sql.ps1` (chờ chủ dự án duyệt trước khi chạy lên SQL Server). Chi tiết: `docs/operations/local-development.md`.

## Phiên làm việc
- **Mỗi task một phiên** (một cuộc trò chuyện), **mỗi task một nhánh + một PR**. Xong task (bàn giao, mở PR) thì mở phiên mới cho task kế tiếp.
- Đầu phiên: đọc `docs/tien-do.md` thay vì dựa vào lịch sử trò chuyện cũ; `git switch dev && git pull`, rồi tạo nhánh con `feat/bNN-<mô-tả>` (việc quy trình, tài liệu: `chore/<mô-tả>`).
- Cuối task: chạy skill `verify-change` → commit lên nhánh con → push nhánh con → `gh pr create --base dev` với mô tả là phần bàn giao. Khi CI xanh và `verify-change` đạt, tác giả tự merge PR vào `dev` (quy định 24/10/2026). Không push thẳng `dev`, không approve, không bật auto-merge. Ngoài các việc này, không commit, push khi chủ dự án chưa yêu cầu (`.agent/rules.md` mục Git).
- Cuối phiên: cập nhật `docs/tien-do.md` (bước, ngày, kết quả, `NOT_RUN` kèm lý do).
- Chỉ compact khi một task kéo dài quá dung lượng; trước khi compact, ghi phần đang làm dở vào `docs/tien-do.md`.

## Bàn giao
Nêu: thay đổi; AC đạt hoặc chưa đạt kèm bằng chứng; kiểm tra đã chạy và kết quả; kiểm tra chưa chạy (`NOT_RUN` và lý do); chốt chặn G1–G10 đã kiểm; docs đã cập nhật; vấn đề còn lại; trạng thái đề xuất (`READY_FOR_REVIEW` hoặc `BLOCKED`). Viết theo mẫu bàn giao của skill `verify-change`; bản này là mô tả PR, kèm link PR và trạng thái CI khi báo lại chủ dự án.
