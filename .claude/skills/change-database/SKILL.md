---
name: change-database
description: Chạy, sửa schema SQL Server của PremixTrack bản 3 (database/schema), viết seed, migration hoặc stored procedure; dùng khi task chạm tới bảng, cột, ràng buộc, chỉ mục, dữ liệu khởi tạo hoặc cách ghi dữ liệu.
---

# Mục đích
Giữ CSDL đúng thiết kế (tên bảng, tên cột của FE — K3), không mất dữ liệu, schema, ERD, baseline và tài liệu luôn khớp nhau.

## Khi dùng
- Chạy hoặc sửa `database/schema/PremixTrack_V3_Schema.sql`, ERD, `database/baseline.json`.
- Thêm, sửa `database/seed/`, `database/migrations/`, `database/procedures/<module>/`.
- Viết hoặc sửa repository ghi nhiều bảng, xóa rồi chèn theo phạm vi, cập nhật theo khóa.

## Điều kiện trước
- Thay đổi schema phải có quyết định đã chốt (đặc tả Phụ lục A, task, hoặc chủ dự án đồng ý trong phiên) và ghi trong mô tả PR (dòng "Đề xuất cập nhật tiến độ") hoặc task.
- **Mọi lệnh ghi lên SQL Server** (tạo DB, login, chạy schema, seed, SP, migration) phải được chủ dự án duyệt từng lần; agent soạn sẵn lệnh, chủ dự án chạy hoặc cho phép chạy.
- Chỉ chạy trên DB `PremixTrack_V3`. Không đụng `PremixTrackDB` (bản deploy cũ, LXC 102) và `PremixTrack_DB` (của GE). Không dùng database thật của doanh nghiệp.
- Thông tin kết nối lấy từ biến môi trường (`SQLCMDSERVER`, `SQLCMDUSER`, `SQLCMDPASSWORD`) hoặc `server/.env`; không ghi vào lệnh trong docs, log, chat.

## Đầu vào
Đặc tả mục 8 và Phụ lục A, B; file SQL và ERD trong `database/schema/`; BR liên quan; feature của task; câu SQL tương ứng ở bản FE (chỉ đọc).

## Quy trình
1. Đọc đặc tả mục 8 và đoạn SQL liên quan.
2. Với thay đổi schema:
   a. Chưa có dữ liệu cần giữ: sửa file schema chính. Đã có dữ liệu: viết migration đánh số `database/migrations/NNN_<mô-tả>.sql` (GV-04), hỏi chủ dự án trước.
   b. Xét tác động: bảng nào tham chiếu, ràng buộc nào đổi, dữ liệu hiện có có vi phạm không.
   c. Cập nhật ERD (`.mermaid`) và `database/baseline.json` (số CHECK, FK, UNIQUE, danh sách bảng/cột) cùng lúc.
   d. `INSERT` vào bảng vừa tạo trong cùng lô phải tách `GO` hoặc chạy ở file riêng (Phụ lục B).
3. Với stored procedure:
   a. Một file `usp_<Module>_<HànhĐộng>.sql`, `CREATE OR ALTER PROCEDURE dbo.usp_…`, `SET NOCOUNT ON; SET XACT_ABORT ON;`.
   b. `BEGIN TRY … END TRY BEGIN CATCH IF @@TRANCOUNT > 0 ROLLBACK; THROW; END CATCH`; nhiều bước có `BEGIN TRAN … COMMIT`.
   c. Lỗi nghiệp vụ: `THROW 50400|50401|50403|50404|50409, N'<thông báo>', 1;` — không `RAISERROR` (G7).
   d. Chỉ lấy, ghi dữ liệu thô; công thức ở `domain/` (G3). Ngày "hôm nay" truyền từ app (G9).
   e. Đọc rồi ghi đồng thời: `WITH (UPDLOCK, HOLDLOCK)` trong transaction. Ghi nhiều dòng: table-valued parameter (`database/procedures/_types/`).
4. Chạy: `database/scripts/run-sql.ps1` (luôn `sqlcmd -f 65001 -b -I`) — chỉ sau khi chủ dự án duyệt. Kiểm số bảng, FK, CHECK, UNIQUE bằng `npm run test:db` (G2) và quét `sys.sql_modules` không có chữ hỏng (G1).
5. Với code ghi dữ liệu: nhiều bảng trong một transaction; tham số khai kiểu; test tích hợp chạy trong transaction rồi hoàn tác: nạp lại không trùng, lỗi giữa chừng không để dữ liệu dở dang.
6. Cập nhật docs: đặc tả (nếu được duyệt), feature liên quan, `docs/operations/local-development.md` nếu có lệnh mới; tiến độ ghi trong mô tả PR (dòng "Đề xuất cập nhật tiến độ"), phiên điều phối cập nhật `docs/tien-do.md`.

## Khi thất bại
- Lỗi khi chạy script: đọc thông báo SQL Server, sửa đúng chỗ, soạn lại lệnh cho chủ dự án chạy lại.
- Thay đổi cần quyết định chưa có: dừng, ghi `Q-xxx`.

## Không làm
Không `DROP` bảng có dữ liệu; không sửa migration đã áp dụng; không đổi tên bảng, cột của FE; không thêm bảng, cột "cho tiện"; không lưu giá trị tính được (BR-13); không dùng tài khoản `sa` trong code ứng dụng; không chép schema, seed, SP của `Premix_GE`.

## Hoàn thành khi
Script chạy được trên database mới (hoặc `NOT_RUN` kèm lệnh soạn sẵn chờ duyệt); SQL, ERD, baseline khớp nhau; test tĩnh (`npm test`: G1, G2, G3, G10) qua; test CSDL qua hoặc `NOT_RUN` có lý do.
