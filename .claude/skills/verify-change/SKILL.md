---
name: verify-change
description: Kiểm tra và bàn giao một thay đổi trong PremixTrack bản 3 trước khi báo xong task; chọn kiểm tra theo rủi ro, chạy lệnh thật, đối chiếu AC, chốt chặn G1–G10 và chuẩn E.4, viết báo cáo bàn giao.
---

# Mục đích
Chứng minh thay đổi đúng bằng bằng chứng thật, báo đúng PASS, FAIL, NOT_RUN.

## Khi dùng
Cuối mỗi task, hoặc trước khi chủ dự án review một phần việc.

## Đầu vào
Task và AC; đặc tả E.4 (mỗi module phải nộp gì); diff hiện tại; lệnh trong `docs/operations/local-development.md` và `package.json` của `server/`, `client/`.

## Quy trình
1. Liệt kê AC của task (mã `AC-<US>-<n>`) và kiểm tra cần cho từng AC (unit, API, CSDL, kiểm tay, đối chiếu đáp án tính tay). Mỗi AC phải trỏ tới một ca test cụ thể (tên ca chứa mã AC với module mới; module cũ dùng `docs/chuyen-giao/TRUY-VET-AC.md`). AC không có ca test là `NOT_RUN` kèm lý do, không báo PASS.
2. Chạy lệnh thật đang có: `server/`: `npm run build`, `npm test` (và `npm run test:db` khi DB đã tạo, được duyệt); `client/`: `npm run build`. Không bịa lệnh chưa tồn tại.
3. Đọc kết quả; lỗi trong phạm vi task thì sửa nguyên nhân và chạy lại.
4. Với công thức: chạy test đối chiếu `server/tests/fixtures/*-expected.json`; so số trên màn hình với bản FE cùng dữ liệu khi có.
5. Với API: kiểm 401 khi không đăng nhập, 403 khi thiếu quyền hoặc ngoài phạm vi nhà máy, 400 khi dữ liệu sai; gói phản hồi `{ success, message, data, meta }`, lỗi `{ success:false, error:{ code, message, details } }`.
6. Kiểm **chốt chặn G1–G10** (kế hoạch mục 5) — ghi PASS / FAIL / NOT_RUN / không áp dụng cho từng dòng:
   | # | Kiểm | Cách kiểm |
   |---|---|---|
   | G1 | Tiếng Việt không hỏng trong SP, seed | Script chạy bằng `sqlcmd -f 65001`; `npm test` quét file `.sql` không có "á»", "áº", "Ã"; `npm run test:db` quét `sys.sql_modules` |
   | G2 | Schema không mất CHECK, FK, UNIQUE, không đổi tên bảng/cột | `npm test` (`schemaBaseline.test.ts`) so file schema với `database/baseline.json`; `npm run test:db` so trên DB thật; đổi schema chỉ qua migration + ERD + quyết định |
   | G3 | SQL không tự tính công thức | `npm test` (`sqlGuards.test.ts`) grep `database/procedures/` không có `/ 30`, `* 30`, `ISNULL(LeadTimeDays`…; review SP chỉ trả dữ liệu thô |
   | G4 | Domain không tự viết lại, lệch BR | Diff `domain/` so với bản FE; sửa domain phải kèm test mới bằng đáp án tính tay; `architecture.test.ts` qua |
   | G5 | Phạm vi nhà máy mặc định từ chối | Test API cho user bị khóa, user không có nhà máy, nhà máy ngoài phạm vi |
   | G6 | Không thêm chức năng ngoài phạm vi | Đối chiếu đặc tả mục 2.3 (không JRP, không gom chuyến) |
   | G7 | Một kiểu báo lỗi | `npm test` grep `RAISERROR` trong `database/` = 0; SP dùng `THROW 50400/50401/50403/50404/50409`; Exception Filter đổi sang HTTP (test `http-exception.filter.test.ts`) |
   | G2a | Bảng chỉ thêm dòng (`sys_Audit_Log`, `fact_Demand_Override`) không bị sửa, xóa | `npm test` (`sqlGuards.test.ts`): không SP, seed, migration nào UPDATE / DELETE / TRUNCATE / MERGE 2 bảng này; login ứng dụng chỉ có EXECUTE |
   | G8 | Test DB không ghi thẳng | Test CSDL dùng `withRollback` (`server/tests/db/dbSandbox.ts`); không có script `node` ghi DB |
   | G9 | "Hôm nay" theo `APP_TIMEZONE` | Chỉ `common/time/today.ts` gọi thời gian hệ thống để lấy ngày; SP nhận ngày làm tham số |
   | G10 | Không dùng hàm chỉ có ở SQL Server 2022 | `npm test` (`sqlGuards.test.ts`) grep `GREATEST`, `LEAST`, `DATETRUNC`, `GENERATE_SERIES`, `IS [NOT] DISTINCT FROM`, `JSON_OBJECT`, `JSON_ARRAY`, `DATE_BUCKET`, `STRING_SPLIT(…, …, 1)`, `APPROX_PERCENTILE`, `WINDOW`; DB đặt `COMPATIBILITY_LEVEL = 150` |
7. Review diff:
   - Hướng phụ thuộc: file trong `domain/` không import lớp ngoài, thư viện hạ tầng, `process.env`; controller không gọi repository.
   - Không có secret, IP nội bộ, chuỗi kết nối, dữ liệu thật trong diff.
   - Không có thay đổi ngoài phạm vi task; không có module nghiệp vụ, SP, schema, seed chép từ `Premix_GE`.
8. Đối chiếu E.4 (User Story, AC, SP, DTO, Guard, phân trang, audit, Swagger, test) cho module của task.
9. Kiểm docs bị ảnh hưởng đã cập nhật (tiến độ ghi trong mô tả PR (dòng "Đề xuất cập nhật tiến độ"), không sửa `docs/tien-do.md`; `docs/chuyen-giao/TRUY-VET-AC.md` cập nhật dòng AC của task: test, trạng thái; `USER-STORIES.md` đổi nhãn `CHƯA LÀM` → `ĐÃ CÓ` khi story xong).
10. Viết bàn giao theo mẫu dưới. Bản bàn giao chính là **mô tả PR** (quy trình PR ở `.agent/rules.md` mục Git); lưu tạm ở thư mục nháp, không commit.
11. Mở PR: commit lên nhánh con (`feat/bNN-<mô-tả>` hoặc `chore/<mô-tả>`, không phải `dev`), `git push -u origin <nhánh>`, rồi `gh pr create --base dev --title "Bước NN (Fxx): <tóm tắt>" --body-file <file bàn giao>`. Không approve, không bật auto-merge, không push thẳng `dev`. Chỉ merge khi CI xanh và các AC đã PASS hoặc NOT_RUN có lý do (`.agent/rules.md` mục Git).
12. Đọc CI của PR (`gh pr checks <số PR>`); CI đỏ thì sửa nguyên nhân trên nhánh con rồi push lại. Ghi link PR và trạng thái CI vào mô tả PR (dòng "Đề xuất cập nhật tiến độ"), báo chủ dự án.

## Mẫu bàn giao (dùng làm mô tả PR)
```
Task: <bước / TASK-xxx>
Thay đổi: <hành vi và thành phần chính>
AC: <từng mã AC-<US>-<n>: PASS / FAIL / NOT_RUN, kèm tên ca test hoặc bằng chứng>
Kiểm tra đã chạy: <lệnh, môi trường, kết quả trên máy dev>
CI: <GitHub Actions: build + npm test (gồm test quét bí mật) + lint ở server/, build ở client/, npm audit chỉ cảnh báo; ghi "chờ CI" khi vừa mở PR>
SP thay đổi: <từng `usp_…`: thêm / sửa tham số, cột trả về gì; repository nào trong server/src/modules/*/repositories phải đổi theo; kết quả `npm run test:db` do chủ dự án chạy ở máy rồi dán vào PR (CI không có SQL Server) — hoặc "không có"; đổi schema thì ghi migration và việc backup DB trước khi chạy>
Kiểm tra chưa chạy: <NOT_RUN và lý do; test:db không chạy trên CI>
Chốt chặn G1–G10: <từng dòng PASS / FAIL / NOT_RUN / không áp dụng>
Docs cập nhật: <đường dẫn>
Đề xuất cập nhật tiến độ: <dòng trạng thái mới cho bảng + tóm tắt ≤ 10 dòng cho file lịch sử>
Vấn đề còn lại: <Q-xxx, rủi ro, hoặc không có>
Trạng thái đề xuất: READY_FOR_REVIEW hoặc BLOCKED
Việc chủ dự án làm sau khi merge: <chạy SP, test:db, kiểm tay… hoặc không có>
```

## Không làm
Không báo PASS khi chưa chạy; không suy ra đúng nghiệp vụ chỉ vì build qua; không xóa, bỏ qua test để qua kiểm tra; không đánh dấu DONE thay chủ dự án; không merge PR khi CI đỏ hoặc còn AC chưa kiểm; không approve hay bật auto-merge; không push thẳng `dev`; không chạy lệnh ghi lên SQL Server khi chưa được duyệt.

## Hoàn thành khi
Mọi AC có trạng thái kèm bằng chứng, G1–G10 có trạng thái từng dòng, E.4 được đối chiếu, báo cáo bàn giao đã viết và đăng làm mô tả PR vào `dev`.
