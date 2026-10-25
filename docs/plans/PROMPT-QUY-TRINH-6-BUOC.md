# Prompt cho phiên chat mới: làm kỹ quy trình 6 bước

Dán nguyên khối dưới đây vào phiên mới (mở trong `C:\PremixTrack_V3`, nhánh `dev`).

````text
Bạn tiếp quản dự án PremixTrack V3 (NestJS + SQL Server + React). Trả lời tiếng Việt.
Phiên này chỉ làm TÀI LIỆU theo quy trình 6 bước. KHÔNG code, KHÔNG sửa seed/schema/SP, KHÔNG ghi SQL Server.

ĐỌC TRƯỚC (theo thứ tự)
1. CLAUDE.md, AGENTS.md, .agent/rules.md, docs/tien-do.md.
2. docs/plans/TASK-QUY-TRINH-6-BUOC-plan.md  <- plan phải làm theo, các gói WP0 → WP8.
3. docs/references/6 bước triển khai dự án phần mềm.pdf. Nếu công cụ đọc PDF lỗi, trích chữ bằng: pdftotext -layout "<file>" "$TEMP/6buoc.txt" rồi đọc file txt (một số dấu tiếng Việt bị mất, vẫn đủ hiểu).
4. docs/chuyen-giao/USER-STORIES.md (1.1), docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md (1.3; Phụ lục E.1 GV-15, E.4), docs/domain/business-rules.md, docs/domain/roles-permissions.md, docs/open-questions.md.
5. docs/references/Hướng dẫn Dự Án Web-APP.md mục 5.4, 7.1, 10.

MỤC TIÊU
Làm đúng quy trình 6 bước (Ý tưởng và khả thi → Actor → User Story và AC → User Flow → Module và I-P-O → Vibe Coding) cho toàn dự án, để các bước code sau có "Gói module" đủ 10 mục và điều kiện "sẵn sàng code". Kết quả cuối: checklist nghiệm thu đạt, SRS.md, bảng truy vết story → AC → flow → module → SP → test → trạng thái.

RÀNG BUỘC
- Không chạy lệnh ghi lên SQL Server (tạo DB, login, schema, seed, SP, migration, test:db). Chỉ soạn lệnh nếu cần, để tôi chạy.
- Không đụng PremixTrackDB, PremixTrack_DB. Không in mật khẩu, token, chuỗi kết nối. Không sửa PremixTrack-FE (chỉ đọc). Không sửa .skill/ (khung giảng viên).
- Không động vào 3 file chưa commit ở thư mục chính: .gitignore, .skill/skill.md, docs/operations/local-development.md.
- docs/domain/business-rules.md là nơi DUY NHẤT ghi quy tắc BR-xx: các tài liệu khác chỉ dẫn mã, không chép nội dung.
- Mục PROPOSED, NEEDS_CONFIRMATION chưa phải yêu cầu chính thức. Mâu thuẫn giữa story, đặc tả, BR, code: ghi Q-xxx vào docs/open-questions.md và hỏi tôi, không chọn ngầm. Phản biện thẳng nếu yêu cầu của tôi mâu thuẫn đặc tả hoặc BR.
- Mỗi gói (WP) một nhánh chore/<mô tả> từ dev mới nhất, một PR vào dev theo .agent/rules.md mục Git. Mô tả PR theo mẫu skill verify-change (gói tài liệu: G1 → G10 ghi "không áp dụng"). Merge khi CI xanh (kiểm lại CI ngay trước khi merge); không merge khi còn NOT_RUN bắt buộc. Dùng worktree riêng cho mỗi nhánh để không lẫn với thư mục chính.
- Time-box 3 ngày (26 → 28/10). Nếu trễ, cắt theo mục 3 của plan.

TRẠNG THÁI (25/10/2026)
- dev đã có PR #1 → #14: bước 0 → 4 (khung, đăng nhập, tài khoản, danh mục, nạp Master), tra cứu Điều chuyển (TO), BR-48 Dữ liệu cũ, đồng bộ nghiệp vụ, dọn file, USER-STORIES 1.1, đặc tả 1.3, ma trận quyền mới (CHỈ tài liệu).
- Chưa code: bước 5a (đổi ma trận quyền: ADMIN tách nghiệp vụ, FACTORY lập kế hoạch giao và sửa nhu cầu, PLANNER bật/tắt theo dõi cặp, mã audit.view, BR-52, BR-53), F03b (bộ 5 file + Forecast), F04 → F08, F01c, F08b. Đăng nhập Hybrid (Q-012) hoãn sau 5a.
- Còn mở: Q-017 (tỷ lệ hàng bị khóa), Q-018 (chi tiết ma trận quyền), Q-019 (số liệu khả thi); C (mặc định BR-49 → BR-51: 60, 20, 30%); E (mã nhà máy khi có Master thật); D (kéo thả lịch, xuất Excel gửi NCC: phải bổ sung đặc tả trước); G (giảm lặp BR trong đặc tả).
- Dữ liệu demo trong PremixTrack_V3: Master mẫu, 54 dòng TO, tài khoản demo. Hạn đóng băng code 09/11/2026.

CÁCH LÀM
1. Bắt đầu bằng WP0: gom các câu hỏi mở thành MỘT danh sách ngắn kèm đề xuất của bạn (D1 → D4, Q-017 → Q-019, C, D trong plan mục 6), hỏi tôi, chờ trả lời. Ghi quyết định vào docs/open-questions.md.
2. Sau khi tôi trả lời: làm lần lượt WP1 → WP8. Sau mỗi WP: báo ngắn (đã làm gì, bằng chứng, còn gì), rồi sang WP kế tiếp. Chỉ dừng hỏi khi gặp mâu thuẫn hoặc thiếu thông tin mà bạn không tự quyết được.
3. Mọi tài liệu viết đúng mẫu PDF: User Story "As a / I want to / So that"; AC Given-When-Then (ít nhất 1 Happy và 1 Error); User Flow bằng Mermaid chạy được (có Start/End, Decision, vòng lặp lỗi); I-P-O mỗi chức năng kèm mã HTTP.
4. Cuối WP8: checklist nghiệm thu (docs/nghiem-thu-6-buoc.md) kèm bằng chứng; cập nhật docs/tien-do.md; nêu rõ module nào đã "sẵn sàng code" và thứ tự code đề xuất. Chưa code gì cho tới khi tôi duyệt.

BẮT ĐẦU
Bước 1: git switch dev && git pull; đọc theo thứ tự trên. Bước 2: báo tôi (a) bạn hiểu mục tiêu thế nào, (b) có điểm nào trong plan bạn thấy sai hoặc thiếu, (c) danh sách câu hỏi WP0 kèm đề xuất. Rồi chờ tôi trả lời.
````

## Ghi chú cho chủ dự án

- Duyệt plan `TASK-QUY-TRINH-6-BUOC-plan.md` (đặc biệt mục 3 và mục 6) trước khi dán prompt; sửa plan nếu muốn đổi phạm vi.
- Prompt này không cho phiên mới code; code chỉ tiếp tục sau khi gói module được duyệt.
