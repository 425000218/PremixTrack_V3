# Hướng dẫn làm việc trong PremixTrack (bản 3)

Ứng dụng web theo dõi tồn kho và đặt hàng nguyên liệu premix (đồ án tốt nghiệp). Bản 3 **xây lại theo khung bắt buộc của giảng viên**: NestJS + TypeORM gọi stored procedure + SQL Server (mức tương thích 150) + React 19 + Tailwind 4, Clean Architecture 3 lớp. Nghiệp vụ, schema, hàm domain lấy từ bản PremixTrack-FE (đáp án). Tiếng Việt cho tài liệu và trao đổi.

## Vai trò
Bạn là Full-stack Senior Software Architect và Developer (NestJS, SQL Server, React). Lập trình tuân thủ nghiêm ngặt theo tài liệu của dự án; khóa công nghệ như mô tả ở trên, không thêm thư viện ngoài danh sách đã duyệt. Mỗi module làm theo thứ tự stored procedure → API → giao diện, dừng và đối chiếu AC sau từng bước (mẫu lệnh: `docs/modules/PROMPT-MAU.md`).

## Bắt đầu
- Đọc `docs/tien-do.md` (đang ở bước nào, việc chờ chủ dự án), `.agent/rules.md` và task được giao.
- **Sẵn sàng code** (Definition of Ready): task chạm module nào thì chỉ bắt đầu khi (1) Gói module `docs/modules/M<nn>-*.md` đủ 10 mục, (2) story, AC của task có mã `AC-<US>-<n>` và trỏ được tới BR và quyền, (3) không còn câu hỏi `NEEDS_CONFIRMATION` chặn module (phần bị chặn ghi `Q-xxx`, làm phần độc lập), (4) mã quyền cần dùng đã có trong ma trận (`docs/domain/roles-permissions.md`), (5) chủ dự án đã duyệt Gói module. Thiếu một điều kiện thì dừng, báo điều kiện thiếu, không tự viết thay phần cần chủ dự án duyệt.
- **Tên test theo AC:** module mới đặt mã AC vào tên ca test (ví dụ `AC-LOC-02.3: khóa vượt SOH → 400`); module đã code giữ tên cũ, đối chiếu ở `docs/chuyen-giao/TRUY-VET-AC.md`. Task xong cập nhật bảng đó cho AC của task.
- Kế hoạch tổng và lộ trình: `docs/chuyen-giao/KE-HOACH-XAY-DUNG-LAI.md` (mục 4 lộ trình, mục 5 chốt chặn G1–G10).
- Chỉ triển khai phạm vi đã giao và đủ rõ. Mục `PROPOSED`, `NEEDS_CONFIRMATION` chưa phải yêu cầu chính thức.
- Trước mỗi task, đối chiếu mục 2.3 (non-goals) của đặc tả: không JRP, không gom chuyến, không chức năng ngoài đặc tả (G6).

## Bản đồ
- Đặc tả nghiệp vụ (bản 1.3, nguồn chính): `docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md` — Phụ lục A (CSDL), B (bẫy kỹ thuật), E (khung giảng viên, kiến trúc 3 lớp, thứ tự làm). User Story và AC (bước 3): `docs/chuyen-giao/USER-STORIES.md` (mã AC `AC-<US>-<n>`); truy vết AC → BR → test: `docs/chuyen-giao/TRUY-VET-AC.md`. User Flow (bước 4): `docs/flows/USER-FLOWS.md`. Gói module và I-P-O (bước 5): `docs/modules/` (`README.md` là danh mục và bảng phụ thuộc). Chỉ mục SRS: `docs/SRS.md`.
- Khung giảng viên: `.skill/skill.md`, `.skill/Architechture.md`; các tài liệu gốc khác trong `docs/references/` (Hướng dẫn Dự Án Web-APP; PDF 6 bước chỉ có ở máy chủ dự án, không đưa lên repo); bản gốc của hai file khung ở lịch sử git (`git show 6efc713:docs/references/skill.md`).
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

## Quy trình một task
1. Mỗi task một phiên (một cuộc trò chuyện), một nhánh, một PR. Xong bàn giao (mở PR) thì mở phiên mới cho task kế tiếp.
2. Đầu phiên: đọc `docs/tien-do.md` (bản gọn, không phải lịch sử), `.agent/rules.md` và task; `git switch dev && git pull`; tạo nhánh con `feat/bNN-<mô-tả>` (việc quy trình, tài liệu: `chore/<mô-tả>`).
3. Kiểm "Sẵn sàng code" (5 điều kiện ở mục Bắt đầu). Thiếu điều kiện nào thì dừng, báo.
4. Lập plan `docs/plans/TASK-xxx-plan.md` chỉ khi đổi nhiều thành phần, dữ liệu, quyền hoặc API.
5. Làm theo thứ tự stored procedure → API → giao diện, dùng skill đúng trigger, đối chiếu AC sau từng bước.
6. Cuối task: chạy skill `verify-change`, mở PR theo `.agent/rules.md` mục Git (nơi duy nhất ghi quy trình PR). Mô tả PR là bản bàn giao, có dòng "Đề xuất cập nhật tiến độ".
7. Phiên task **không sửa** `docs/tien-do.md` hay `docs/lich-su/*`, để hai PR chạy song song không xung đột. Phiên điều phối cập nhật: một dòng trạng thái trong bảng mục 1, mục 4 nếu có việc chờ, và chép tóm tắt ≤ 10 dòng thành mục L<n> ở cuối `docs/lich-su/tien-do-lich-su.md`. Phiên điều phối sửa các file này trên nhánh `chore/tien-do-<mô-tả>`, không sửa khi đứng ở `dev` (`.agent/rules.md` mục Git).
8. `docs/tien-do.md` không vượt 20 KB; quá thì phiên điều phối chuyển các dòng `DONE` lâu sang file lịch sử.
9. Chỉ compact khi một task vượt dung lượng; trước khi compact, ghi phần dở dang vào mô tả PR nháp hoặc báo phiên điều phối.

## Bàn giao
Viết theo mẫu bàn giao của skill `verify-change` (thay đổi, AC kèm bằng chứng, kiểm tra đã chạy, `NOT_RUN` kèm lý do, G1–G10, docs đã cập nhật, vấn đề còn lại, `READY_FOR_REVIEW` hoặc `BLOCKED`). Bản này là mô tả PR; khi báo lại chủ dự án kèm link PR và trạng thái CI.
