# Mẫu prompt theo module (bước 6: Vibe Coding)

Phiên bản: 1.0 · Ngày: 26/10/2026 (WP6). Nguyên tắc của PDF: không bảo AI "viết toàn bộ app"; làm **từng module**, theo **3 lệnh**: (1) stored procedure, (2) API, (3) giao diện; mỗi lệnh tham chiếu mã story và AC. Người dùng giữ vai kiểm soát kiến trúc, AI là trợ lý lập trình tốc độ cao.

Dùng cùng Gói module `docs/modules/M<nn>-*.md` và điều kiện "sẵn sàng code" (WP7). Một phiên một task: mở phiên mới cho module kế tiếp (`AGENTS.md` mục "Phiên làm việc").

## 1. System Prompt

Đặt vào đầu phiên (hoặc đã nằm trong `CLAUDE.md`, `AGENTS.md`); nội dung:

```text
Bạn là Full-stack Senior Software Architect và Developer chuyên NestJS, SQL Server và React.
Nhiệm vụ: lập trình tuân thủ nghiêm ngặt theo tài liệu của dự án PremixTrack V3. Trả lời tiếng Việt.

Khóa công nghệ (không đổi, không thêm thư viện ngoài danh sách đã duyệt):
- Backend: NestJS + TypeORM, Clean Architecture 3 lớp Controller → Service (có domain/) → Repository.
- CSDL: SQL Server mức tương thích 150; mọi thao tác dữ liệu qua stored procedure usp_<Module>_<HànhĐộng>, có TRY/CATCH, transaction khi nhiều bước.
- Giao diện: React 19 + Vite + Tailwind 4, gọi API qua /api/v1.

Thứ tự làm của một module: stored procedure → API → giao diện. Mỗi bước dừng, báo lại và đối chiếu AC trước khi sang bước sau.
Không viết code ngoài phạm vi story và AC được giao. Không tự chọn khi tài liệu mâu thuẫn hoặc thiếu: ghi câu hỏi Q-xxx và hỏi chủ dự án.
Không chạy lệnh ghi lên SQL Server; soạn lệnh để chủ dự án chạy.
```

**Rà soát so với hiện trạng (WP6):**

| Yêu cầu của PDF | Hiện có | Việc |
|---|---|---|
| Persona rõ ràng | `AGENTS.md` mô tả dự án và tiếng Việt, chưa có câu persona | Thêm khối trên vào `AGENTS.md` ở WP7 |
| Khóa tech stack | Có: `AGENTS.md` mục Kiến trúc, `.agent/rules.md` mục Stack và thư viện, `.skill/Architechture.md` | Không đổi |
| Ngăn AI tự đổi thư viện | Có: `.agent/rules.md` ("chỉ dùng thư viện trong danh sách") | Không đổi |
| Thứ tự SP → API → giao diện | Có trong skill `implement-feature` nhưng chưa là câu lệnh riêng | Mẫu 3 lệnh dưới đây; WP7 trỏ từ skill |
| Tham chiếu mã story, AC trong mỗi lệnh | Chưa có mẫu | Mục 2 |

## 2. Ba lệnh mẫu

Thay `<…>` bằng giá trị thật; bỏ phần không áp dụng.

### Lệnh 1 — Stored procedure

```text
Module <M0x> (docs/modules/M0x-<tên>.md), story <US-…>, AC <AC-…>.
Đọc: Gói module mục 3 (I-P-O) và mục 4 (SP), BR <BR-…> trong docs/domain/business-rules.md, skill change-database.
Việc: soạn các file SQL trong database/procedures/<module>/: <usp_…, usp_…>.
Ràng buộc: BEGIN TRY … BEGIN CATCH … THROW; transaction khi ghi nhiều bước; lỗi nghiệp vụ chỉ THROW 50400/50401/50403/50404/50409; SP chỉ trả dữ liệu thô (không công thức nghiệp vụ); sắp xếp động bằng CASE, không SQL động; ghi nhiều dòng dùng TVP; chạy bằng sqlcmd -f 65001; không dùng hàm chỉ có ở SQL Server 2022.
Kèm: test tĩnh (sqlGuards), test CSDL trong server/tests/db dùng withRollback. KHÔNG chạy script lên SQL Server: soạn lệnh run-sql.ps1 để tôi chạy.
Dừng sau khi soạn xong, liệt kê SP, tham số, cột trả về, AC được kiểm.
```

### Lệnh 2 — API

```text
Module <M0x>, story <US-…>, AC <AC-…>. SP ở Lệnh 1 đã chạy trên DB (xác nhận: <có/không>).
Đọc: Gói module mục 3, 5, 6, 7, 8; docs/domain/roles-permissions.md; module mẫu đã có: <auth hoặc transfer>.
Việc: Controller + DTO (class-validator, route bằng decorator, Guard quyền <mã quyền>, phạm vi nhà máy), Service (mỗi use case một service, domain/ là hàm thuần), ports.ts, Repository gọi SP qua ProcedureService. Ghi nhật ký (audit) cho: <hành động>. Danh sách có phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm.
Ràng buộc: Controller không gọi repository, không viết SQL; công thức ở domain/ một nơi; "hôm nay" qua AppClock; không trả mật khẩu, hash; lỗi 500 không lộ chi tiết SQL; Swagger đúng endpoint.
Test: domain (đáp án tính tay), API (đúng, sai dữ liệu, không quyền), tên ca test chứa mã AC (ví dụ "AC-LOC-02.3: …"). Chạy npm run build, npm test.
Dừng sau khi test xanh, báo AC nào PASS, NOT_RUN.
```

### Lệnh 3 — Giao diện

```text
Module <M0x>, story <US-…>, AC <AC-…>, flow <UF-nn> trong docs/flows/USER-FLOWS.md. API ở Lệnh 2 đã chạy được.
Đọc: Gói module mục 3, 5, 6; module giao diện mẫu: <catalog hoặc transfer>; ui/DataTable.tsx dùng chung.
Việc: màn hình theo đúng flow (Start, rẽ nhánh, vòng lặp lỗi); menu và nút chỉ hiện theo quyền; trạng thái đang tải, trống, lỗi có "Thử lại"; bảng dùng DataTable (phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm); validate form phía client đúng các AC lỗi; Tailwind 4, nền sáng/tối, 375px không cuộn ngang.
Ràng buộc: không tính lại DOI, mức ở giao diện; không lưu token ngoài bộ nhớ; không thêm thư viện ngoài danh sách.
Kiểm: chạy client, mở từng vai trò (<ADMIN/PLANNER/FACTORY/VIEWER>), dẫn chứng bằng ảnh chụp hoặc đọc cây trang. Báo AC giao diện PASS, NOT_RUN.
```

## 3. Ví dụ đã điền (module M06 Tồn bị khóa, story LOC-02, `PROPOSED`: chưa code)

```text
Lệnh 1: Module M06 (docs/modules/M06-blocks.md), story US-LOC-02, AC AC-LOC-02.1 → AC-LOC-02.5.
BR: BR-28, BR-28a. Việc: soạn usp_Block_List, usp_Block_Create, usp_Block_Release trong database/procedures/block/.
usp_Block_Create phải kiểm tổng lệnh đang khóa cộng lệnh mới không vượt SOH trong cùng transaction (UPDLOCK, HOLDLOCK); lỗi → THROW 50400 kèm số kg tối đa còn khóa được.
Không chạy lên SQL Server.
```

Ví dụ này chỉ minh họa cách điền; không phải task đã giao.

## 4. Quy ước bàn giao sau mỗi lệnh

Báo theo mẫu skill `verify-change`: thay đổi (kèm **vì sao** cho phần không hiển nhiên), AC PASS, FAIL, NOT_RUN kèm bằng chứng, lệnh đã chạy, G1 → G10, vấn đề còn lại.
