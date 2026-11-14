# Quy tắc làm việc

MUST: bắt buộc khi điều kiện xuất hiện. SHOULD: nên làm mặc định. MAY: tùy chọn.

## Nghiệp vụ và phạm vi
- MUST không tự thêm quyền, trạng thái, quy tắc nghiệp vụ hoặc chức năng ngoài đặc tả `docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md` (mục 2.3 non-goals: không JRP, không gom chuyến, không AI, điều xe, BOM).
- MUST dùng quy tắc trong `docs/domain/business-rules.md` (bản đồng bộ từ PremixTrack-FE, 24/10/2026), tham chiếu mã `BR-xx`; không chép quy tắc sang chỗ khác.
- MUST không coi mục `PROPOSED`, `NEEDS_CONFIRMATION`, `UNKNOWN` là đã chốt. Nếu task cần một mục như vậy: hỏi chủ dự án, hoặc làm phần độc lập và ghi rõ.
- Mâu thuẫn giữa docs, code, file mẫu, bản FE: ghi nguồn và câu hỏi `Q-xxx`; không chọn ngầm một bên. Bản FE là đáp án nghiệp vụ; `Premix_GE` chỉ tham khảo phần khung.

## Kiến trúc (đặc tả Phụ lục E.0)
- MUST theo 3 lớp Controller → Service (có `domain/`) → Repository; Controller không gọi repository, không viết SQL; Service chỉ biết interface ở `ports.ts`.
- MUST giữ `domain/` là hàm thuần: không import NestJS, TypeORM, `mssql`, `xlsx`, React, `process.env`; không gọi thời gian hệ thống (ngày chốt, "hôm nay" là tham số). Test `server/tests/unit/architecture.test.ts` kiểm điều này.
- MUST đặt công thức vị thế, mức cảnh báo, dự phóng ở **một nơi** (`domain/`); SQL và giao diện không tính lại (G3).
- MUST không viết lại hàm domain đã có ở FE; chép kèm test. Sửa domain phải có test mới bằng đáp án tính tay (G4).
- SHOULD dùng mẫu đã có trong code mới trước khi tạo mẫu mới.

## Dữ liệu và CSDL
- MUST coi `database/schema/PremixTrack_V3_Schema.sql` là nguồn chuẩn, **giữ nguyên tên bảng, tên cột của FE** (K3); thêm, đổi, xóa bảng hoặc cột chỉ qua skill `change-database`, migration trong `database/migrations/` và quyết định ghi lại.
- MUST sửa cả SQL và ERD khi đổi schema; test so số CHECK, FK, UNIQUE với `database/baseline.json` phải qua (G2).
- MUST mọi thao tác dữ liệu qua stored procedure `dbo.usp_<Module>_<HànhĐộng>` (chủ dự án chốt C4 ngày 15/10/2026), một file mỗi procedure trong `database/procedures/<module>/`, có `BEGIN TRY … BEGIN CATCH … THROW`; nhiều bước có transaction; ghi nhiều dòng dùng table-valued parameter.
- MUST báo lỗi nghiệp vụ trong SP chỉ bằng `THROW 50400/50401/50403/50404/50409` (không `RAISERROR`) (G7).
- MUST SP chỉ trả dữ liệu thô; không có `/ 30`, `* 30`, `ISNULL(LeadTimeDays, 7)` hay công thức nghiệp vụ trong SQL (G3).
- MUST chạy script SQL bằng `sqlcmd -f 65001` (UTF-8) (G1); không dùng hàm chỉ có ở SQL Server 2022 (G10).
- MUST không tạo DB, login, không chạy script ghi lên SQL Server khi chủ dự án chưa duyệt từng lệnh. Không đụng `PremixTrackDB` (bản deploy cũ) và `PremixTrack_DB` (của GE). Test ghi dữ liệu chỉ chạy trong transaction rồi hoàn tác (G8).

## Bảo mật
- MUST kiểm đăng nhập, quyền (đọc từ CSDL mỗi request — A6) và phạm vi nhà máy ở server cho mọi API; mặc định từ chối khi không xác định được phạm vi (G5).
- MUST không đưa mật khẩu, JWT secret, chuỗi kết nối, IP nội bộ vào source, docs, log, test hay chat; cấu hình mẫu ở `.env.example`.
- MUST không commit `.env`, file Forecast thật, dữ liệu thật chưa ẩn danh; không chép dữ liệu thật vào `tests/`.
- MUST không trả mật khẩu hoặc hash ra API; lỗi 500 không lộ chi tiết SQL.

## Stack và thư viện
- MUST chỉ dùng thư viện trong `docs/chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md`; thêm thư viện khác phải hỏi chủ dự án, ghi lý do, đưa tối đa 2 phương án (`skill.md` mục 2).
- MUST dùng `npm`, giữ `package-lock.json`.
- MUST lấy "hôm nay" qua một hàm duy nhất theo `APP_TIMEZONE` (`server/src/common/time/today.ts`) và truyền ngày từ app vào SP (G9).

## Git
Quy trình Pull Request bản nhẹ (chủ dự án chốt ngày 17/10/2026; sửa ngày 24/10/2026: dự án một người, tác giả tự merge khi CI xanh). Remote: `origin` = GitHub `425000218/PremixTrack_V3` (private), nhánh chính `dev`.
- MUST làm mỗi task trên một nhánh con cắt từ `dev` mới nhất, tên dạng `feat/bNN-<mô-tả>` (ví dụ `feat/b03-danh-muc`); việc không phải bước code (quy trình, tài liệu) dùng `chore/<mô-tả>`.
- MUST gộp việc nhỏ để giảm số PR (chủ dự án duyệt 26/10/2026): việc nhỏ không phải bước code (sửa một vài dòng tài liệu, cập nhật `docs/tien-do.md`, sửa lỗi chính tả, dọn dẹp) **không mở PR riêng**. Sửa ngày 14/11/2026 (chủ dự án duyệt), vì phiên task chạy trong worktree riêng không thấy thay đổi chưa commit ở thư mục chính:
  - Phiên task gặp việc nhỏ ngoài phạm vi: ghi trong mô tả PR (dòng "Đề xuất cập nhật tiến độ"), không tự sửa `docs/tien-do.md`.
  - Phiên điều phối tự làm được (vài dòng tài liệu, `.gitignore`, dọn dẹp): **làm luôn** trong PR tiến độ `chore/tien-do-<mô-tả>` kế tiếp, không ghi danh sách.
  - Mục 3l "Việc nhỏ chờ gộp" của `docs/tien-do.md` chỉ dành cho việc **phải chờ** (cần chủ dự án quyết, cần phiên task, cần quyền ghi SQL); phiên điều phối thêm mục trong PR tiến độ.
  - Muốn gộp một việc ở 3l vào PR của task nào thì phiên điều phối viết việc đó vào prompt giao task; phiên task không tự lấy việc từ danh sách.
  - Chỉ mở PR `chore/` riêng khi việc đủ lớn (đổi quy tắc, quy trình, nhiều tài liệu) hoặc chặn task kế tiếp. Phần việc nhỏ trong PR vẫn ghi rõ ở mục "Docs cập nhật" của mô tả PR.
- MUST giữ thư mục chính sạch khi đứng ở `dev` (14/11/2026): không sửa file được theo dõi khi đang ở `dev`. Phiên điều phối cần sửa `docs/tien-do.md`, `docs/lich-su/*` hay tài liệu khác thì tạo nhánh `chore/tien-do-<mô-tả>` trước rồi mới sửa; thư mục chính đứng trên nhánh này giữa hai lần ghi tiến độ là bình thường (phiên task cắt worktree từ `origin/dev`).
- MUST cuối task: chạy skill `verify-change`, commit lên nhánh con, push nhánh con, mở PR vào `dev` bằng `gh pr create --base dev`. Mô tả PR là phần bàn giao theo mẫu của `verify-change` (AC, lệnh đã chạy, `NOT_RUN`, G1–G10).
- MUST merge PR vào `dev` chỉ khi CI xanh và `verify-change` đã đạt (không merge khi còn `NOT_RUN` cho AC hoặc G1–G10 bắt buộc). Tác giả tự merge.
- MUST tự merge (merge commit) ngay khi PR đủ điều kiện trên, không hỏi lại từng PR (chủ dự án chốt 25/10/2026); kiểm lại CI ngay trước khi merge, rồi báo kết quả. Còn `NOT_RUN` bắt buộc hoặc CI đỏ thì không merge, báo lại chủ dự án.
- MUST NOT push thẳng `dev`, bật auto-merge hoặc approve PR. GitHub không cho tác giả tự approve PR của mình, nên không đặt yêu cầu approval cho `dev`; chỉ đặt yêu cầu CI xanh.
- MUST NOT commit, push ngoài các việc trên khi chủ dự án chưa yêu cầu (ví dụ commit giữa chừng, push nhánh khác, force-push).
- CI (GitHub Actions, `.github/workflows/ci.yml`) chạy build, `npm test` (gồm test quét bí mật `noSecretsInRepo.test.ts`), lint khi có PR vào `dev`, `npm audit` chỉ cảnh báo; không chạy `test:db`, nên PR đổi SP phải có kết quả `test:db` chạy ở máy (mô tả PR ghi rõ số ca PASS). Lệnh ghi lên SQL Server vẫn phải được chủ dự án duyệt từng lệnh. CI đỏ thì sửa trên nhánh con, không làm yếu test.

## Cách làm
- SHOULD lập plan cho thay đổi nhiều thành phần, schema, quyền hoặc API.
- MAY tự quyết chi tiết nhỏ, đảo ngược được (tên hàm, tách file) trong phạm vi task.
- Chủ dự án phải hiểu được code: SHOULD giữ code đơn giản, giải thích ngắn khi bàn giao những chỗ không hiển nhiên.
- MUST phản biện thẳng: khi yêu cầu mâu thuẫn với đặc tả, `BR-xx` hoặc quy tắc này, nói rõ mâu thuẫn và dừng phần đó (ghi `Q-xxx` nếu cần), không làm theo ngầm.
- MUST nêu ngắn TẠI SAO cho mỗi thay đổi không hiển nhiên khi bàn giao, không chỉ nêu cái gì.
- MUST đo trước khi tối ưu hiệu suất. SP mới hoặc đổi truy vấn lớn kèm kiểm tra execution plan (`skill.md` mục 4, chạy SQL cần chủ dự án duyệt); danh sách phân trang, lọc, sắp xếp ở SP. Không thêm cache hay chỉ mục khi chưa có số đo.

## Kiểm chứng
- MUST kiểm từng AC của task và chạy kiểm tra phù hợp (skill `verify-change`, gồm chốt G1–G10).
- MUST không xóa hoặc làm yếu test để che lỗi; không sửa quy tắc đã chốt để test qua.
- MUST báo `NOT_RUN` khi chưa chạy được; không báo PASS giả.
- MUST cập nhật docs bị ảnh hưởng (feature, đặc tả nếu được duyệt, `docs/operations/local-development.md`, `docs/open-questions.md`); tiến độ thì ghi dòng "Đề xuất cập nhật tiến độ" trong mô tả PR, phiên điều phối cập nhật `docs/tien-do.md`.
