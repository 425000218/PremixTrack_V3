# Câu hỏi gửi giảng viên (PremixTrack bản 3)

Soạn 28/10/2026 (phiên điều phối, chủ dự án ủy quyền) để chủ dự án **gửi nguyên văn**; chưa gửi cho ai. Mỗi câu có: bối cảnh, phương án, phương án nhóm đang làm theo, hệ quả nếu giảng viên trả lời khác.

Nguồn: `docs/open-questions.md` (Q-023, Q-005, Q-006), `docs/chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md` (R1, R2, Q-N02 → Q-N05), mục 16.2 của đặc tả.
Công sức "làm lại" dưới đây là **ước tính của người soạn, chưa đo**; đóng băng code 20/11/2026 (dời từ 09/11), nên câu trả lời đến càng muộn càng khó đổi.

**Cập nhật 28/10/2026:** chủ dự án đã chốt phương án nhóm cho các câu dưới đây (ghi ở mục "Nhóm đang làm theo" của từng câu, mã Q-053 → Q-058 ở `docs/open-questions.md`). Đó là quyết định của chủ dự án, **chưa có trả lời của giảng viên**; mọi mục đều "chờ giảng viên xác nhận". **Q-N05: đã chốt** (chủ dự án chọn Hybrid ngày 01/11/2026, Q-012, và báo giảng viên đã chốt đúng phương án này; không cần gửi nữa).

Thứ tự gửi nên theo mức ảnh hưởng: Q-N02 → Q-N05, Q-023, R1, R2, rồi Q-005.

---

## Nhóm 1. Kiến trúc và khung bắt buộc

### Q-N02. SELECT có phải qua stored procedure không; công thức nghiệp vụ đặt ở TypeScript được không

**Câu gửi thầy:** "Thưa thầy, khung yêu cầu mọi thao tác dữ liệu qua stored procedure. Em hiểu cả đọc (SELECT) lẫn ghi, nên em làm mọi truy vấn qua `EXEC dbo.usp_...`. Công thức nghiệp vụ (tính vị thế, mức cảnh báo, dự phóng tồn, đề xuất lịch giao) em đặt ở lớp `domain/` bằng TypeScript (hàm thuần, có test), còn stored procedure chỉ trả dữ liệu thô. Thầy cho phép cách này không, hay công thức phải nằm trong SQL?"

- **Bối cảnh:** bản FE (đáp án nghiệp vụ) đã có công thức bằng TypeScript và test tay; khung ghi "business rule ở backend, một nơi".
- **Phương án:** (a) SELECT cũng qua SP; công thức ở `domain/` TypeScript. (b) Công thức tính trong SQL (trong SP).
- **Nhóm đang làm theo:** (a) (chủ dự án chốt 28/10/2026, chờ giảng viên xác nhận; Q-053). Đã làm xong toàn bộ module theo (a). Hệ quả: `/health` đọc metadata qua SP `usp_System_Health` (Q-002), thêm ở PR health.
- **Nếu thầy chọn (b):** phải viết lại công thức vị thế, dự phóng 28 ngày, đề xuất lịch giao sang T-SQL và viết lại phần test; dễ trái BR (công thức ở một nơi, G3). Ước tính nhiều tuần, **không kịp** đóng băng 09/11; khi đó nhóm xin giảng viên chấp nhận (a) hoặc chỉ chuyển phần nhỏ nhất.
- **Nếu thầy nói SELECT không bắt buộc qua SP:** không phải làm lại gì (chỉ nới lỏng).

### Q-N03. SQL Server 2022 (mức tương thích 150) có được không

**Câu gửi thầy:** "Máy em cài SQL Server 2022 Express, đặt compatibility level 150 (tương đương 2019) và không dùng hàm riêng của 2022. Thầy chấp nhận cách này, hay bắt buộc cài đúng bản 2019?"

- **Phương án:** (a) Chấp nhận 2022 với mức 150. (b) Bắt buộc cài đúng 2019.
- **Nhóm đang làm theo:** (a) (chủ dự án chốt 28/10/2026, chờ giảng viên xác nhận; Q-054); G10 giữ nguyên: script và SP không dùng hàm chỉ có ở 2022 để chạy được trên 2019.
- **Nếu thầy chọn (b):** cài lại SQL Server 2019 trên máy dev và máy chấm, chạy lại schema, SP, seed, `npm run test:db`; không phải sửa code nếu G10 đúng. Ước tính khoảng 1 ngày.

### Q-N04. Gói phản hồi API `{ success, message, data, meta }` có bắt buộc không

**Câu gửi thầy:** "Gói phản hồi `{ success, message, data, meta }` theo mẫu Swagger của thầy là bắt buộc hay chỉ tham khảo? Em đang làm đúng theo mẫu (lỗi: `{ success: false, error: { code, message, details } }`)."

- **Phương án:** (a) Giữ đúng mẫu. (b) Mẫu khác do thầy chỉ định.
- **Nhóm đang làm theo:** (a), cả server và client (chủ dự án chốt 28/10/2026, chờ giảng viên xác nhận; Q-055).
- **Nếu thầy chỉ định mẫu khác:** sửa một chỗ ở `server/src/common/` (gói phản hồi, Exception Filter) và lớp gọi API ở client, cập nhật test API. Ước tính 0,5 đến 1 ngày.

### Q-N05. Đăng nhập dùng JWT Bearer hay cookie HttpOnly

**Câu gửi thầy:** "Đăng nhập dùng JWT Bearer (gửi token trong header, như mẫu Swagger) hay cookie HttpOnly? Em đang dùng JWT Bearer, quyền được đọc lại từ CSDL mỗi request."

- **Phương án:** (a) JWT Bearer (token trong bộ nhớ giao diện, không lưu `localStorage`). (b) Cookie HttpOnly.
- **Đã chốt (chủ dự án chốt 01/11/2026; giảng viên đã chốt đúng phương án này theo chủ dự án báo cùng ngày, chưa có văn bản):** (c) **Hybrid**: access token JWT Bearer 15 phút trong bộ nhớ giao diện + refresh token 7 ngày ở cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`, xoay vòng, thu hồi khi đăng xuất. Làm trước khi thầy trả lời. Lệch mẫu slide ở một điểm: refresh token không nằm trong body (vì ở cookie HttpOnly); hỏi thầy chấp nhận không. Kế hoạch: `docs/plans/TASK-AUTH-REFRESH-plan.md`.
- **Nếu thầy chọn (b):** đổi cách phát, đọc token ở auth của server; thêm cấu hình CORS, cookie, chống CSRF; sửa client (bỏ header, bật `withCredentials`) và test đăng nhập. Ước tính 1 đến 2 ngày.

---

## Nhóm 2. Lưới Kế hoạch giao không phân trang

### Q-023. Lưới F07 có được không phân trang

**Câu gửi thầy:** "Thưa thầy, khung yêu cầu mọi bảng danh sách có phân trang (Tất cả, 50, 20, 10), sắp xếp, lọc, tìm. Riêng màn Kế hoạch giao hàng theo tuần là lưới nhập liệu (mỗi dòng một cặp nhà máy × nguyên liệu, 7 ô ngày), nút Lưu gửi cả lưới trong một transaction và dòng nào không còn trong lưới thì bị xóa. Nếu cắt trang thì phải lưu theo từng trang, dễ mất dòng và báo xung đột giả (409). Em đề xuất giữ lưới không phân trang, vẫn có lọc theo nhà máy, nguyên liệu, nhà cung cấp và ô tìm kiếm. Thầy chấp nhận không, hay bắt buộc phân trang?"

- **Phương án:** (a) Không phân trang; vẫn lọc nhà máy, NL, NCC, tìm. (b) Phân trang theo cặp NM × NL (mỗi trang một nhóm cặp, Lưu theo trang).
- **Nhóm đang làm theo:** (a) (chủ dự án chốt 27/10/2026, xác nhận lại 28/10/2026, `CONFIRMED`, chờ giảng viên xác nhận).
- **Ảnh minh họa:** [lưới ở vai trò ADMIN](../playwright-mcp/kq-kehoach-admin.png) · [PLANNER lưu có cảnh báo](../playwright-mcp/kq-kehoach-planner-luu-canh-bao.png) · [màn hình 375px](../playwright-mcp/kq-kehoach-375px.png)
- **Nếu thầy bắt buộc (b):** đổi `usp_DeliveryPlan_SaveWeek` và API để lưu theo trang (không xóa dòng ngoài trang), mốc `lastUpdatedAt` theo trang, thêm phân trang vào giao diện F07 và viết lại test AC liên quan. Ước tính 2 đến 3 ngày; nằm trong 10–18/11 là kịp.

---

## Nhóm 3. Thư viện cần thầy cho ý kiến

### R1. Thư viện đọc Excel (`xlsx 0.18.5` có lỗ hổng đã công bố)

**Câu gửi thầy:** "`xlsx 0.18.5` trên npm là bản cuối, có lỗ hổng đã công bố (prototype pollution, ReDoS); bản sửa của SheetJS chỉ phát hành qua CDN riêng, không qua npm. Em đề xuất (a) cài SheetJS bản mới từ CDN chính thức của SheetJS, giữ được bộ đọc đã chạy, chỉ đổi nguồn cài; hệ thống chỉ đọc file do người dùng nội bộ tải lên và có giới hạn dung lượng. Hoặc (b) đổi sang `exceljs` (có trên npm, còn bảo trì). Thầy chọn cách nào?"

- **Phương án:** (a) SheetJS bản mới từ CDN chính thức. (b) `exceljs`.
- **Nhóm đang làm theo:** (a) (chủ dự án chốt 28/10/2026, chờ giảng viên xác nhận; Q-056). `server/package.json` đã cài `xlsx` 0.20.3 từ `cdn.sheetjs.com`; danh sách công nghệ xin duyệt đã sửa ghi 0.20.3.
- **Nếu thầy chọn (b):** viết lại bộ đọc 5 file ngày chốt, Master, Forecast và phần xuất Excel đề nghị mua; chạy lại test nạp (phải giữ mục tiêu nạp ≤ 20 giây, Q-019). Ước tính 1 đến 2 ngày. Nếu thầy đồng ý (a): không phải làm gì thêm.

### R2. `@tanstack/react-query` mới dùng một chỗ

**Câu gửi thầy:** "`@tanstack/react-query` hiện mới dùng một chỗ. Em đề xuất (b) bỏ, chỉ dùng `axios` cho gọn, trừ khi thầy muốn em dùng thống nhất cho mọi màn hình (a) để minh họa cache phía client."

- **Phương án:** (a) Dùng thống nhất cho mọi màn hình. (b) Bỏ, chỉ dùng `axios`.
- **Nhóm đang làm theo:** (b) (chủ dự án chốt 28/10/2026, chờ giảng viên xác nhận; Q-057). Thực tế V3 không cài `@tanstack/react-query` lẫn `axios` (client dùng `fetch` qua `apiRequest`), nên R2 không còn hiệu lực với V3; danh sách xin duyệt đã sửa cho khớp. Câu "chỉ dùng `axios`" ở trên nên đọc là "không dùng react-query".
- **Nếu thầy chọn (a):** thêm lại thư viện và chuyển các màn hình đang gọi `axios` trực tiếp sang hook `useQuery`, `useMutation`, kiểm lại từng màn hình. Ước tính 2 đến 3 ngày; có thể không kịp, khi đó xin chấp nhận (b).

---

## Nhóm 4. Triển khai (chỉ gửi nếu muốn thầy cho ý kiến)

### Q-005. Giới hạn trang Swagger `/api/docs`

**Câu gửi thầy:** "Trang Swagger `/api/docs` chỉ mô tả API; gọi thử vẫn phải bấm Authorize và mỗi API vẫn kiểm quyền ở server. Trên máy chấm, thầy muốn trang này luôn mở, hay chỉ mở khi chạy chế độ phát triển?"

- **Phương án:** (a) Chỉ bật khi `NODE_ENV` khác `production`. (b) Luôn mở như hiện tại.
- **Nhóm đang làm theo:** (b) (chủ dự án chốt 28/10/2026, chờ giảng viên xác nhận; Q-005): trang luôn mở trong mạng nội bộ; mã quyền `api-docs.view` giữ trong ma trận nhưng không dùng để chặn trang.
- **Nếu thầy chọn (a):** thêm một điều kiện ở `app.setup.ts` và một test; thầy chấm trên bản production sẽ không thấy trang (cần chạy chế độ dev để xem). Ước tính dưới nửa ngày.

### Q-006. `trust proxy` khi triển khai sau reverse proxy

Không cần giảng viên: phụ thuộc sơ đồ triển khai của nhóm. Chủ dự án giao cho task deploy riêng lên LXC 101 (28/10/2026; điều còn thiếu ở Q-058). `TRUST_PROXY` đã có từ RS-03 (PR #46), mặc định tắt; bật khi sau reverse proxy. Chỉ hỏi thầy nếu thầy chỉ định sẵn sơ đồ máy chấm.

---

## Bảng theo dõi

| Câu | Ngày gửi | Trả lời | Ngày trả lời |
|---|---|---|---|
| Q-N02 | | | |
| Q-N03 | | | |
| Q-N04 | | | |
| Q-N05 | | | |
| Q-023 | | | |
| R1 | | | |
| R2 | | | |
| Q-005 | | | |
