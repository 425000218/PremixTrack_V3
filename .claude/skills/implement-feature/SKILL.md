---
name: implement-feature
description: Triển khai hoặc sửa một chức năng PremixTrack bản 3 có nghiệp vụ, quyền hoặc nhiều lớp (Controller, Service + domain, Repository gọi stored procedure, giao diện); dùng khi có task với AC rõ ràng.
---

# Mục đích
Hiện thực đúng một task trong 3 lớp Controller → Service → Repository (đặc tả Phụ lục E.0) và có bằng chứng cho từng AC.

## Khi dùng
Task thêm hoặc sửa hành vi sản phẩm (API, use case, công thức, stored procedure, màn hình). Không cần cho sửa chữ trong docs.

## Điều kiện trước
- Có task (`docs/tasks/TASK-xxx.md` hoặc bước trong `docs/chuyen-giao/KE-HOACH-XAY-DUNG-LAI.md`) với phạm vi và AC; không `BLOCKED` (nếu BLOCKED, chỉ làm phần độc lập được ghi rõ).
- **Sẵn sàng code** (`AGENTS.md` mục "Bắt đầu"): Gói module `docs/modules/M<nn>-*.md` của module đủ 10 mục và chủ dự án đã duyệt; AC của task có mã `AC-<US>-<n>`. Thiếu thì dừng, báo điều kiện thiếu; không tự viết thay phần cần duyệt.
- Các BR và quyền task dùng có trạng thái `CONFIRMED`, hoặc chủ dự án đã chấp nhận giá trị tạm.
- Đã đối chiếu mục 2.3 (non-goals) của đặc tả (G6).

## Đầu vào
1. Task, feature được link, AC.
2. `BR-xx` trong `docs/domain/business-rules.md` (BR-49 → BR-51, BR-48: đặc tả 7.2b); `docs/domain/roles-permissions.md`.
3. Đặc tả: mục 5 (I-P-O), E.0 (lớp), E.1 (GV-01 → GV-17), E.2 (SP, phân trang, audit của module), E.4 (phải nộp gì).
4. Hàm domain đã chép ở `server/src/modules/<module>/domain/` và câu SQL tương ứng ở bản FE (`server/src/modules/*/infrastructure/`, chỉ đọc) để dịch sang SP.
5. Lệnh thật trong `docs/operations/local-development.md` và `package.json`.

## Quy trình
1. Đọc task, Gói module, AC, BR, quyền. Liệt kê AC (theo mã `AC-<US>-<n>`) sẽ kiểm và test nào kiểm AC nào (`docs/chuyen-giao/TRUY-VET-AC.md`). Story, AC, flow, I-P-O chưa có thì dừng ở điều kiện sẵn sàng code, không viết vào lúc code (GV-15). Làm theo thứ tự stored procedure → API → giao diện; mỗi bước báo lại và đối chiếu AC trước khi sang bước sau (mẫu lệnh: `docs/modules/PROMPT-MAU.md`).
2. Khảo sát code trong `server/src/` (và `client/src/` nếu có giao diện) và test hiện có. Không đoán tên file.
3. Đặt từng phần đúng lớp:
   - **Service / domain**: quy tắc BR là hàm thuần trong `domain/`; không import NestJS, TypeORM, `mssql`, `process.env`; không gọi thời gian hệ thống (ngày chốt, "hôm nay" là tham số). Ưu tiên dùng hàm đã chép từ FE.
   - **Service**: mỗi use case một service (`services/<tên>.service.ts`, một phương thức công khai — DEC-18); nhận repository qua interface ở `ports.ts` (DI token); kiểm quyền, phạm vi nhà máy (mặc định từ chối — G5); ném lỗi `src/common/errors.ts`.
   - **Repository**: cài interface, gọi `ProcedureService.execute('usp_<Module>_<HànhĐộng>', params)` với tham số khai kiểu; nhiều bước → transaction (`ProcedureService.withTransaction`). Không chứa quy tắc nghiệp vụ.
   - **Stored procedure**: một file `database/procedures/<module>/usp_<Module>_<HànhĐộng>.sql`, `CREATE OR ALTER`, `SET NOCOUNT ON`, `BEGIN TRY … BEGIN CATCH … THROW; END CATCH`, transaction khi nhiều bước, TVP khi ghi nhiều dòng, khóa `UPDLOCK, HOLDLOCK` khi đọc rồi ghi. Lỗi nghiệp vụ chỉ `THROW 50400/50401/50403/50404/50409, N'…', 1` (G7). Chỉ trả dữ liệu thô (G3). Không hàm riêng của 2022 (G10).
   - **Controller**: route bằng decorator dưới `/api/v1`, DTO + class-validator (GV-05), Guard quyền theo mã trong `auth/domain/permissions.ts`, Swagger decorator (GV-12); danh sách có `page`, `pageSize` (`all`/50/20/10), `sort`, `order`, `search` + lọc riêng, trả `paginated(...)` (GV-08). Thao tác ghi quan trọng ghi audit (GV-09).
   - **Giao diện**: chỉ hiển thị kết quả API; không tính lại DOI hoặc mức cảnh báo; bảng danh sách dùng component phân trang chung.
4. Thay đổi nhiều lớp, schema, quyền hoặc API: ghi plan ngắn vào `docs/plans/TASK-xxx-plan.md` trước khi sửa.
5. Viết test trước hoặc cùng lúc với code: unit cho domain (đáp án tính tay) và service (repository giả); test API (đúng, sai dữ liệu, 401, 403, ngoài phạm vi); test CSDL chạy trong transaction rồi hoàn tác (G8). Module mới: **tên ca test chứa mã AC** (ví dụ `AC-LOC-02.3: …`); mỗi AC có ít nhất một ca (Happy hoặc Error đúng loại của AC).
6. Triển khai lát cắt nhỏ; chạy test sau mỗi lát.
7. Ghi nhiều bảng: kiểm rằng lỗi giữa chừng không để lại dữ liệu dở dang.
8. Cập nhật docs bị ảnh hưởng; xem lại diff, loại thay đổi ngoài phạm vi.
9. Dùng skill `verify-change` để chạy kiểm tra (gồm G1–G10) và viết bàn giao.

## Khi thất bại
- Lỗi kỹ thuật trong phạm vi: tìm nguyên nhân, sửa, chạy lại kiểm tra liên quan.
- Thiếu quyết định nghiệp vụ: thêm `Q-xxx` vào `docs/open-questions.md`, đánh dấu phần đó `BLOCKED`, làm tiếp phần độc lập.
- Không sửa BR, AC, API đã chốt hay hàm domain chép từ FE chỉ để test qua.

## Không làm
Không đổi stack, không thêm thư viện ngoài danh sách công nghệ; không thêm chức năng ngoài phạm vi; không sửa schema ngoài skill `change-database`; không viết SQL trong service hay controller; không chép module nghiệp vụ, SP, schema, seed của `Premix_GE`; không chép nội dung BR vào code comment dài hay vào skill.

## Hoàn thành khi
Mọi AC trong phạm vi có bằng chứng; `npm test` và `npm run build` (server, client) qua; Swagger cập nhật; docs đã đồng bộ; câu hỏi còn lại đã ghi.
