# Câu hỏi chưa chốt (bản 3)

Câu hỏi gửi giảng viên (Q-N02 → Q-N05, R1, R2) xem ở `docs/chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md` và mục 16.2 của đặc tả. File này ghi câu hỏi phát sinh khi làm bản 3.

| Mã | Ngày | Câu hỏi | Ảnh hưởng | Trạng thái |
|---|---|---|---|---|
| Q-001 | 15/10/2026 | Kế hoạch (mục 3) và Phụ lục A ghi baseline FE có "61 CHECK, 52 FK, 17 UNIQUE", nhưng file `PremixTrack_Lean_Schema.sql` của FE thực có **58 CHECK, 52 FK, 15 UNIQUE + 1 chỉ mục duy nhất (UX_Plan_Key) = 16**. Con số 61/17 có thể đếm từ DB deploy (gồm cả migration?) hay đếm nhầm? | Baseline G2 đang lấy số đếm từ file: bản 3 = 58 + 6 = 64 CHECK, 53 FK, 16 UNIQUE (`database/baseline.json`). Nếu DB deploy có thêm ràng buộc không nằm trong file, cần bổ sung vào schema. | `NEEDS_CONFIRMATION`: chủ dự án đếm trên `PremixTrackDB` (chỉ đọc `sys.check_constraints`) hoặc xác nhận số của file |
| Q-002 | 15/10/2026 | `/api/v1/health` kiểm DB bằng câu `SELECT DB_NAME(), compatibility_level FROM sys.databases`, tức là đọc metadata, không đọc dữ liệu nghiệp vụ, và không qua stored procedure. Như vậy có được coi là đúng GV-03 không? | Nếu thầy yêu cầu tuyệt đối, đổi sang `usp_System_Health`. Khi đó health sẽ báo DOWN cho tới lúc SP được tạo. | `PROPOSED`: giữ câu đọc metadata, chờ câu trả lời Q-N02 |
