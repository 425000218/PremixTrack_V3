# User Stories và Acceptance Criteria — PremixTrack V3 (bước 3 của quy trình 6 bước)

Phiên bản: 1.4 (03/11/2026: thêm US-ALL-06, US-ALL-07, Q-060) · 1.3 (01/11/2026: thêm US-ALL-04, US-ALL-05, Q-059) · 1.2 (26/10/2026: WP3, thêm bảng truy vết `TRUY-VET-AC.md`, chốt Q-017 → Q-019 và mặc định BR-49 → BR-51) · 1.1 (25/10/2026) · Chủ dự án chốt Q1 → Q16 ngày 25/10/2026 (mục VI).
Nguồn: bản nháp 1.0 của chủ dự án (`docs/MOCK_DT/USER-STORIES.md`, 15 story) đã rà theo đặc tả, `docs/domain/business-rules.md`, ma trận quyền và schema hiện có; thêm story còn thiếu; đổi mã AC.
Đây là **nguồn chính thức cho bước 3** (User Story, AC). Quy tắc nghiệp vụ vẫn ở `docs/domain/business-rules.md` (mã `BR-xx`) và đặc tả `DAC-TA-NGHIEP-VU-PREMIXTRACK.md`; file này không chép lại quy tắc, chỉ dẫn mã.

## 0. Cách đọc

- Mã story: `US-<nhóm>-<số>`; nhóm: `ALL` (mọi vai trò), `POS` (vị thế), `ADM`, `SUP` (PLANNER), `LOC` (FACTORY), `VIE` (VIEWER).
- Mã AC: `AC-<mã story không có "US-">.<số>`, ví dụ `AC-LOC-01.3` là AC thứ 3 của `US-LOC-01`. Mã này dùng làm tên ca test. Mã AC của đặc tả cũ (`AC-03.01`, `AC-T39.xx`, `AC-T36.xx`) vẫn giữ trong đặc tả; cột "Nguồn" ghi chúng khi có.
- Trạng thái mỗi story: `ĐÃ CÓ` (đã làm và merge vào `dev`), `CHƯA LÀM` (có bước trong lộ trình), `ĐỔI QUYỀN` (cần task sửa ma trận quyền trước, mục II).
- Trạng thái nội dung: `CONFIRMED` (chủ dự án chốt), `PROPOSED` (đề xuất, chưa là yêu cầu chính thức). Mục `PROPOSED` ghi rõ tại chỗ.
- Danh sách (bảng) nào cũng có: phân trang (Tất cả, 50, 20, 10), sắp xếp, lọc, tìm kiếm (`.skill/skill.md` mục 8). Không lặp lại ở từng story trừ khi có điểm riêng.

## I. Actor

### I.1. Actor người dùng

| Mã vai trò (DB, code) | Tên nghiệp vụ trong file này | Phạm vi nhà máy | Trách nhiệm |
|---|---|---|---|
| `ADMIN` | Quản trị hệ thống | `ALL` | Tài khoản, vai trò và quyền, cấu hình chung, thuộc tính danh mục, nhật ký. **Không làm nghiệp vụ điều phối hàng** (Q2). |
| `PLANNER` | Điều phối trưởng chuỗi cung ứng (SUP Execution) | `ALL` | Nạp Master, Forecast, bộ 5 file; bật/tắt theo dõi cặp; đề xuất và lập kế hoạch giao cho **mọi nhà máy** (kể cả thay nhà máy khi vắng); đề nghị mua; khóa hàng, sửa nhu cầu. |
| `FACTORY` | Điều phối viên nhà máy (Local Execution) | `ASSIGNED` | Lập kế hoạch giao, sửa tay nhu cầu, khóa/mở khóa hàng, xem vị thế và TO của **nhà máy được gán** (Q3). |
| `VIEWER` | Cấp quản lý, giám sát | `ALL` | Chỉ xem: Bảng điều khiển, vị thế, tồn bị khóa, kế hoạch giao, TO. |

Mã vai trò giữ `PLANNER`, `FACTORY` (Q1). Tên "SUP Execution", "Local Execution" chỉ là tên nghiệp vụ trong tài liệu và tên hiển thị có thể đặt ở màn hình Phân quyền; không đổi mã trong CSDL, code, test.

### I.2. Actor hệ thống và bên ngoài (Secondary, Q12)

| Actor | Loại | Hành vi | Story liên quan, quyền |
|---|---|---|---|
| ERP D365 (qua file Excel người dùng xuất) | Secondary System | Cung cấp Master Data và 5 file mỗi ngày chốt (On Hand, Movement, PO Pending, PO receipt, Transfer Order). Không có kết nối trực tiếp. | US-SUP-01 (Master), US-SUP-04 (5 file), US-LOC-04 (xem TO sau khi nạp). PLANNER nạp file; quyền `import.run` |
| Bộ phận lập Forecast | Secondary (ngoài hệ thống) | Gửi file "RM Usage", cuối mỗi tuần một version. | US-SUP-03. PLANNER nạp file; `import.run` |
| Bộ phận mua hàng | Secondary (ngoài hệ thống) | Nhận file Excel đề nghị mua, tạo PO trên D365 và ghi mã đề nghị vào ghi chú PO (BR-27, BR-27b). | US-SUP-07 (xuất Excel, đổi trạng thái); PLANNER dùng `purchase-request.export`, `purchase-request.status`. Bộ phận này không đăng nhập hệ thống nên không có mã quyền riêng |

Actor Secondary không có tài khoản: mọi hành vi của họ đi vào hệ thống qua file, do một người dùng có quyền tương ứng thực hiện.

## II. Ma trận quyền sau Q1 → Q4 (`CONFIRMED` ngày 26/10/2026, Q-018; đã đối chiếu số mã với seed, Q-020)

Chi tiết từng mã: `docs/domain/roles-permissions.md`. Tóm tắt thay đổi so với seed hiện tại (59 dòng quyền, 28 mã):

| Thay đổi | Từ | Thành | Ghi chú |
|---|---|---|---|
| Q2: ADMIN bỏ quyền nghiệp vụ | ADMIN có đủ 28 mã | ADMIN bỏ 8 mã: `import.run`, `demand-override.edit`, `block.create`, `block.release`, `delivery-plan.edit`, `purchase-request.create`, `purchase-request.status`, `purchase-request.export` | ADMIN vẫn giữ các mã xem (`*.view`), `catalog.view`, `material.edit`, `supplier.edit`, `threshold.edit`, `system-config.edit`, `user.*`, `role.*`, `api-docs.view` (`CONFIRMED` Q-018: giữ quyền xem để hỗ trợ người dùng) |
| Q4: bật/tắt theo dõi cặp | `factory-material.edit` chỉ ADMIN | Chuyển sang PLANNER (ADMIN bỏ) | |
| Q3: FACTORY lập kế hoạch, sửa nhu cầu | FACTORY không có | FACTORY thêm `delivery-plan.edit`, `demand-override.edit` (chỉ nhà máy được gán) | Nút "Đề xuất" của FACTORY chỉ áp cho cặp trong nhà máy được gán (BR-36b đã lọc theo phạm vi) |
| Q7: xem nhật ký | Chưa có mã | Mã mới `audit.view` cho ADMIN | |
| A4 (đặc tả 3.3) | "ADMIN luôn đủ mọi quyền, tính trong code" | ADMIN là vai trò hệ thống với **bộ quyền cố định theo bảng trên**, tính trong code, không sửa, không xóa | Ảnh hưởng AC-T39.04, D1, A4 và test ADMIN đủ quyền; sửa ở task quyền |

Kết quả: ADMIN 20 mã, PLANNER 18, FACTORY 10, VIEWER 6 (tổng 54 dòng, 29 mã). Mã `transfer.view` (PR #8) có sẵn và giữ nguyên cho cả 4 vai trò; trước WP2 bảng ở `roles-permissions.md` bỏ sót mã này. Seed, code, test làm ở bước 5a.

## III. User Stories

### PHÂN HỆ 0: DÙNG CHUNG (mọi vai trò)

#### US-ALL-01: Đăng nhập (F01a) · `ĐÃ CÓ`
**As a** người dùng đã có tài khoản, **I want to** đăng nhập bằng tên đăng nhập và mật khẩu, **So that** tôi vào đúng chức năng và phạm vi nhà máy của mình.
- **AC-ALL-01.1 (Happy):** Given tài khoản đang hoạt động; When nhập đúng tên đăng nhập và mật khẩu; Then vào Trang chủ, menu và nút chỉ hiện theo quyền của vai trò.
- **AC-ALL-01.2 (Error):** Given tên đăng nhập hoặc mật khẩu sai; When bấm "Đăng nhập"; Then hệ thống báo **một thông báo chung**, không nói sai phần nào.
- **AC-ALL-01.3 (Security):** Given một IP đã sai quá 5 lần trong 15 phút; When thử tiếp; Then bị chặn tạm.
- **AC-ALL-01.4 (Security):** Given tài khoản đã khóa (`IsActive = 0`); When đăng nhập đúng mật khẩu; Then không vào được (cùng thông báo chung).
Nguồn: đặc tả 5.1, 6.2; AC-01.01, AC-01.02.

#### US-ALL-02: Đổi mật khẩu của mình và đăng xuất (F01a) · `ĐÃ CÓ`
**As a** người dùng, **I want to** đổi mật khẩu và đăng xuất, **So that** tôi giữ an toàn tài khoản.
- **AC-ALL-02.1 (Happy):** Given đã đăng nhập; When nhập mật khẩu cũ đúng và mật khẩu mới ≥ 8 ký tự; Then đổi thành công, mật khẩu mới dùng được.
- **AC-ALL-02.2 (Error):** Given mật khẩu cũ sai; When bấm đổi; Then 400, mật khẩu cũ vẫn dùng được.
- **AC-ALL-02.3 (Happy):** Given đã đăng nhập; When bấm "Đăng xuất"; Then phiên hủy, gọi API sau đó → 401. (Từ US-ALL-03: đăng xuất còn thu hồi refresh token, xem AC-ALL-03.4.)
Nguồn: đặc tả 5.1.

#### US-ALL-03: Duy trì phiên đăng nhập (F01a) · `ĐÃ CÓ` (task `feat/auth-refresh-token`, Q-012 Hybrid, bổ sung 01/11/2026; chờ merge `dev`)
**As a** người dùng đã đăng nhập, **I want to** giữ phiên khi tải lại trang và khi access token hết hạn, **So that** tôi không bị bắt đăng nhập lại giữa ca làm việc mà token bị đánh cắp cũng chỉ dùng được trong thời gian ngắn.
- **AC-ALL-03.1 (Security):** Given đăng nhập đúng; When server trả phản hồi; Then có cookie refresh token với cờ `HttpOnly; Secure (production); SameSite=Strict; Path=/api/v1/auth`, access token sống 15 phút, và body **không** chứa refresh token.
- **AC-ALL-03.2 (Happy):** Given cookie refresh còn hạn (7 ngày); When gọi `POST /auth/refresh`; Then nhận access token mới và cookie mới, refresh token cũ không dùng lại được.
- **AC-ALL-03.3 (Security):** Given một refresh token đã được xoay vòng; When ai đó trình lại token cũ; Then 401, mọi refresh token của người dùng đó bị thu hồi, có dòng nhật ký `auth.refresh.reuse`.
- **AC-ALL-03.4 (Happy):** Given đã đăng nhập; When bấm "Đăng xuất"; Then refresh token trong CSDL bị thu hồi, cookie bị xóa, gọi `/auth/refresh` sau đó → 401.
- **AC-ALL-03.5 (Security):** Given một người dùng có phiên; When đổi mật khẩu, quản trị đặt lại mật khẩu, khóa hoặc xóa tài khoản; Then mọi refresh token của người đó bị thu hồi.
- **AC-ALL-03.6 (Happy):** Given đã đăng nhập; When tải lại trang (F5) hoặc access token hết hạn giữa chừng; Then giao diện tự refresh một lần, gọi lại request, không bị đưa về trang đăng nhập; refresh thất bại mới về trang đăng nhập.
Nguồn: `open-questions.md` Q-012; kế hoạch `docs/plans/TASK-AUTH-REFRESH-plan.md`; đặc tả 5.1, 11, GV-11.

#### US-ALL-04: Đổi ngôn ngữ giao diện VI/EN · `CHƯA LÀM` (Q-059, chủ dự án chốt 01/11/2026; kế hoạch `docs/plans/TASK-I18N-plan.md`, Gói module `docs/modules/M12-giao-dien-da-ngon-ngu.md`)
**As a** người dùng (mọi vai trò), **I want to** đổi giao diện giữa tiếng Việt và tiếng Anh bằng một nút, **So that** tôi và đồng nghiệp nói tiếng Anh dùng được hệ thống mà không phụ thuộc người khác dịch.
Không có BR; đặc tả mục 9 (quy ước giao diện) và 11 (lưu ở trình duyệt). Không cần mã quyền mới: ngôn ngữ là lựa chọn trên máy của mỗi người, không chạm ma trận quyền, không SP, không schema, không API.
- **AC-ALL-04.1 (Happy):** Given chưa từng chọn ngôn ngữ trên máy này; When mở trang (Đăng nhập hoặc sau đăng nhập); Then giao diện tiếng Việt, `document.documentElement.lang` là `vi`, `document.title` tiếng Việt.
- **AC-ALL-04.2 (Happy):** Given đang ở một màn hình bất kỳ (kể cả màn Đăng nhập); When bấm nút VI/EN ở chân thanh bên (chân ngăn kéo dưới 768px, `AC-LAY-06.1`; hoặc ở góc trên màn Đăng nhập; *đổi vị trí theo yêu cầu chủ dự án 10/11/2026, trước đây ở Header*); Then mọi chữ cố định của giao diện (menu, tiêu đề, nhãn cột, nút, hộp thoại, trạng thái đang tải, trống, lỗi, nhãn mức cảnh báo) đổi ngay và đồng bộ trên mọi màn hình, không tải lại trang; `document.documentElement.lang` và `document.title` đổi theo; nút có tên truy cập (`aria-label`) theo ngôn ngữ đang chọn và cho đọc được trạng thái đang bật.
- **AC-ALL-04.3 (Happy):** Given đã chọn EN; When tải lại trang (F5), mở tab mới hoặc đăng xuất rồi đăng nhập lại; Then vẫn là EN. Lựa chọn lưu ở `localStorage` khóa `premixtrack_language`, giá trị `vi` hoặc `en`; giá trị khác (hỏng, bị sửa tay) → dùng mặc định `vi`.
- **AC-ALL-04.4 (Edge):** Given giao diện EN; When xem thông báo lỗi do server trả (400, 403, 409…), tên nhà máy, nguyên liệu, nhà cung cấp, nhóm, tên và mô tả vai trò, hoặc nội dung nhật ký; Then giữ nguyên đúng bản server trả (tiếng Việt), **không dịch**. Dịch thông báo theo mã lỗi là việc có thể làm sau, **chưa phải yêu cầu** (đặc tả Phụ lục B).
- **AC-ALL-04.5 (Happy):** Given VI hoặc EN; When hiển thị số và ngày giờ ở bất kỳ màn hình nào; Then số theo **một** quy ước `1,234.5` (dấu phẩy nhóm nghìn, dấu chấm thập phân) ở cả hai ngôn ngữ, ngày giờ theo **một** kiểu `dd/MM/yyyy HH:mm` ở cả hai ngôn ngữ, đúng múi giờ cấu hình `APP_TIMEZONE` (không viết cứng `Asia/Ho_Chi_Minh` trong client), cùng đi qua một bộ định dạng `fmt` (không còn `toLocale…('vi-VN')` hay `Intl.NumberFormat` rời rạc). **Giới hạn** (*chủ dự án duyệt 14/11/2026*): AC này áp cho chữ hiển thị; ô nhập ngày gốc `<input type="date">` hiển thị theo ngôn ngữ của trình duyệt hoặc hệ điều hành (ví dụ mm/dd/yyyy trên Chrome tiếng Anh, dd/mm/yyyy trên Chrome tiếng Việt), không theo ngôn ngữ đã chọn trong ứng dụng; giá trị gửi lên server vẫn là `yyyy-MM-dd`. Không làm thành phần chọn ngày riêng trong phạm vi đồ án.
- **AC-ALL-04.6 (Error):** Given từ điển `vi` và `en` chia file theo module; When biên dịch và chạy test; Then TypeScript báo lỗi khi `en` thiếu khóa so với `vi` (cùng bộ khóa, không khóa rỗng); và một test quét các `.tsx` ngoài `client/src/i18n/`, đếm chuỗi có dấu tiếng Việt so với danh sách miễn trừ (chú thích, tên riêng ghi rõ lý do): danh sách chỉ được giảm, **về 0** khi hoàn tất. Đây là chốt chặn hoàn tất của cả nhóm task i18n.
- **AC-ALL-04.7 (Security):** Given lựa chọn ngôn ngữ và chủ đề (US-ALL-05) cần nhớ trên máy; When quét mã nguồn giao diện; Then `localStorage` chỉ xuất hiện trong `client/src/i18n/` và `client/src/theme/`, chỉ với **đúng hai khóa** `premixtrack_language` và `premixtrack_theme`, không khóa nào khác; `sessionStorage`, `document.cookie`, IndexedDB, Cache Storage vẫn cấm toàn bộ `client/src/`; không lưu token, tên đăng nhập hay dữ liệu cá nhân. Đây là **nới có điều kiện** của `unit/clientTokenStorage.test.ts` (đặc tả mục 11), không phải làm yếu test: giá trị hai khóa không phải token. **Bổ sung 06/11/2026 (Q-064, `AC-POS-01.6`):** thư mục thứ ba `client/src/ui/columns/` được dùng `localStorage` với đúng một họ khóa `premixtrack_cols:u<mã người dùng>:<mã bảng>` (giá trị chỉ là danh sách mã cột); hai khóa trên và các cấm khác giữ nguyên. **Bổ sung 08/11/2026 (`AC-LAY-01.5`):** thư mục thứ tư `client/src/layout/sidebar/` được dùng `localStorage` với đúng một họ khóa `premixtrack_sidebar:u<mã người dùng>` (giá trị chỉ là `full`, `rail` hoặc `hidden`).
- **AC-ALL-04.8 (Edge):** Given `localStorage` bị chặn hoặc ném lỗi (chế độ riêng tư, chính sách trình duyệt); When mở trang và bấm đổi ngôn ngữ; Then giao diện vẫn dùng được, mặc định `vi`, đổi ngôn ngữ vẫn có tác dụng trong phiên hiện tại, không báo lỗi cho người dùng.
Nguồn: đặc tả 9, 11, Phụ lục B; Q-059; ý tưởng cơ chế tham khảo (không chép) từ bản FE `src/i18n`.

#### US-ALL-05: Chế độ giao diện sáng/tối · `CHƯA LÀM` (Q-059; cùng task với US-ALL-04)
**As a** người dùng (mọi vai trò), **I want to** chọn giao diện theo máy, sáng hoặc tối, **So that** tôi đọc số liệu dễ chịu trong điều kiện ánh sáng của mình và không bị buộc theo thiết lập hệ điều hành.
Không có BR; đặc tả mục 9. Không cần mã quyền mới (lựa chọn trên máy của mỗi người); không chạm ma trận quyền, SP, schema, API. Hiện CSS chỉ theo `prefers-color-scheme`, chưa có nút.
- **AC-ALL-05.1 (Happy):** Given chưa từng chọn chủ đề trên máy này; When mở trang; Then chế độ là "Theo máy": giao diện theo `prefers-color-scheme` của hệ điều hành, và đổi theo ngay khi hệ điều hành đổi, không tải lại.
- **AC-ALL-05.2 (Happy):** Given bất kỳ màn hình nào; When bấm nút ba trạng thái (Theo máy / Sáng / Tối) và chọn Sáng hoặc Tối; Then toàn bộ giao diện áp ngay chủ đề đã chọn trên mọi màn hình, ghi đè thiết lập hệ điều hành, không tải lại; nút cho đọc được trạng thái đang chọn (tên truy cập theo ngôn ngữ đang chọn).
- **AC-ALL-05.3 (Happy):** Given đã chọn Tối; When tải lại trang (F5) hoặc mở tab mới; Then vẫn Tối và **không nháy** chủ đề sai trước khi giao diện vẽ. Lựa chọn lưu ở `localStorage` khóa `premixtrack_theme`, giá trị `system`, `light` hoặc `dark`.
- **AC-ALL-05.4 (Edge):** Given `localStorage` bị chặn, ném lỗi hoặc giá trị khóa không thuộc ba giá trị trên; When mở trang; Then dùng "Theo máy", giao diện vẫn dùng được, đổi chủ đề vẫn có tác dụng trong phiên.
- **AC-ALL-05.5 (Security):** Given lựa chọn chủ đề lưu ở trình duyệt; When quét mã nguồn giao diện (kể cả `client/index.html` nếu có đoạn áp chủ đề sớm); Then chỉ đúng hai khóa `premixtrack_language` và `premixtrack_theme` trong `localStorage`, như `AC-ALL-04.7`; không khóa nào khác.
- **AC-ALL-05.6 (Happy):** Given Header sau đăng nhập; When xem ở 375×812, 768×1024 và 1280×800; Then nút ngôn ngữ và nút sáng/tối **gom thành một cụm nhỏ** (từ 768px cụm nằm ở **chân thanh bên**, dưới 768px ở **chân ngăn kéo**, `AC-LAY-06.1`, để Header vẫn một hàng; *đổi theo yêu cầu chủ dự án 10/11/2026, trước đây ở thanh tiện ích xanh rồi trên thanh trên/menu tài khoản*); ở 375px Header chiếm **đúng 1 hàng** (`AC-ALL-07.6`), không cuộn ngang trang, mọi mục menu vẫn tới được (qua ngăn kéo, `AC-ALL-07.5`). *(Bản cũ: "tối đa 2 hàng" với menu cuộn ngang; M2 của US-ALL-07 siết thành 1 hàng, chuyển menu sang sidebar/ngăn kéo; cụm vào thanh tiện ích hoặc menu tài khoản.)*
- **AC-ALL-05.7 (Happy):** Given chế độ Sáng và chế độ Tối; When duyệt mọi màn hình ở 375px, 768px, 1280px; Then không cuộn ngang trang, không chữ chìm vào nền, màu mức cảnh báo vẫn kèm chữ hoặc biểu tượng (đặc tả mục 9).
Nguồn: đặc tả 9, 11; Q-059.

#### US-ALL-06: Nhận diện thương hiệu ĐH Lạc Hồng và giao diện phẳng · `CHƯA LÀM` (Q-060, chủ dự án chốt 03/11/2026; kế hoạch `docs/plans/TASK-UI-BRAND-plan.md`, Gói module `docs/modules/M13-giao-dien-thuong-hieu.md`; mốc M1, M3, M4)
**As a** người dùng (mọi vai trò), **I want to** thấy giao diện mang màu, font và logo của Trường Đại học Lạc Hồng, phẳng và dễ đọc ở cả chế độ sáng lẫn tối, **So that** tôi nhận ra ngay đây là hệ thống của trường và đọc được số liệu rõ ràng; và **chủ dự án** muốn sau này đổi ba màu thương hiệu chỉ phải sửa một chỗ.
Không có BR; đặc tả mục 9 (Giao diện) và 11 (lưu ở trình duyệt). Không cần mã quyền mới: chỉ đổi cách hiển thị, không chạm ma trận quyền, SP, schema, API, nghiệp vụ. Giữ nguyên cơ chế sáng/tối của `US-ALL-05` (lớp `dark`, `theme-init.js`, đúng hai khóa `localStorage`) và song ngữ của `US-ALL-04`. Mọi AC dưới đây kiểm được bằng test tĩnh (`server/tests/unit/`) hoặc đo trên trình duyệt thật; cột "Test dự kiến" ở `TRUY-VET-AC.md` mục 3d.
- **AC-ALL-06.1 (Happy):** Given file duy nhất `client/src/theme/brand.css`; When đọc tầng gốc; Then có đúng ba màu thương hiệu **đặc** cho mỗi chủ đề: sáng đỏ `#8D1D41`, vàng `#DFB240`, xanh `#274F9D`; tối đỏ `#E5738F`, vàng `#DFB240`, xanh `#8FAEEA`; nền `#FFFFFF` (sáng) và `#101826` (tối); chữ `#1E2A3F` (sáng) và `#E6EBF5` (tối). Không có gradient. Không có đen thuần (`#000`, `#000000`, `black`, `rgb(0 0 0)`) ở bất kỳ file nào của `client/` (ngoài file ảnh logo).
- **AC-ALL-06.2 (Happy):** Given thiết kế màu **hai tầng** trong `brand.css`: tầng gốc (6 giá trị thương hiệu `--brand-red`, `--brand-yellow`, `--brand-blue` và bản `-dark`, cùng các giá trị trung tính gốc cho nền và chữ) và tầng vai trò (`primary`, `accent`, `highlight`, `surface`, `fg`, `line`…); When xem định nghĩa các vai trò; Then mỗi vai trò chỉ là `var(--…)` trỏ về một màu gốc (không viết mã màu lại), mặc định xanh = `primary` (nút chính, liên kết, focus), đỏ = `accent` (thanh nhận diện, mục sidebar đang chọn), vàng = `highlight`; And When đổi **một** giá trị gốc (ví dụ `--brand-blue`) hoặc đổi **một dòng** ánh xạ vai trò (ví dụ `--primary: var(--brand-red)`) trên trình duyệt thật; Then màu của nút chính, liên kết, vòng focus (hoặc của vai trò đã đổi) ở **mọi** trang đổi theo, không phải sửa file nào khác ngoài `brand.css`, không đổi cấu trúc mã.
- **AC-ALL-06.3 (Error):** Given mã nguồn giao diện; When test tĩnh quét `client/src/**` (ngoài `brand.css`), `client/index.html`, `client/public/**/*.{js,css,html}`; Then **không có** mã màu thập lục phân, `rgb(`, `rgba(`, `hsl(`, `oklch(`, `color-mix(` với màu cố định hay tên màu CSS cố định (ngoài `brand.css`); mã màu chỉ ở `brand.css`. File ảnh logo (`client/public/brand/`) không thuộc phạm vi quét. Test này đã đạt ngay hiện nay (0 mã màu cố định) nên **khóa từ M1**.
- **AC-ALL-06.4 (Error):** Given component và trang; When test tĩnh quét lớp màu thô của Tailwind (`slate-`, `sky-`, `red-`, `amber-`, `yellow-`, `emerald-`, `green-`, `purple-`, `violet-`, `rose-`, `orange-`, `bg-white`, `text-white`, `bg-black`, `text-black`); Then số chỗ dùng nằm trong danh sách miễn trừ khởi đầu bằng số hiện có (417 `slate-`, 67 `sky-`, 215 màu trạng thái theo đo 03/11/2026) và **chỉ được giảm** qua các mốc, **về 0 ở cuối M4**; component và trang chỉ dùng tên vai trò (`bg-primary`, `text-fg`, `border-line`…). Ngoại lệ còn lại phải ghi lý do trong danh sách.
- **AC-ALL-06.5 (Error):** Given giao diện phẳng; When test tĩnh quét `client/src/**`; Then không có `gradient`; không có bóng nặng (`shadow-md`, `shadow-lg`, `shadow-xl`, `shadow-2xl`, `drop-shadow`); bo góc chuẩn là 4px (`rounded` = 4px, token `--radius`), không có bo lớn hoặc dạng viên thuốc (`rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-full`) trừ ngoại lệ **có lý do ghi trong danh sách** (ví dụ chấm tròn trạng thái); phần tử nổi (hộp thoại, danh sách thả xuống) chỉ được dùng một bóng nhẹ duy nhất qua token. Số chỗ bo lớn (13) và bóng (5) hiện có chỉ giảm, về mức ngoại lệ ghi lý do ở cuối M4.
- **AC-ALL-06.6 (Happy):** Given font Roboto (SIL OFL 1.1); When mở bất kỳ trang nào (kể cả Đăng nhập); Then chữ hiển thị bằng Roboto nạp từ `client/public/fonts/` (định dạng woff2, `@font-face` trong CSS, `font-display: swap`), **không** gọi Google Fonts hay bất kỳ máy chủ ngoài nào (mọi request font cùng nguồn gốc), không thêm thư viện npm; hỗ trợ đầy đủ dấu tiếng Việt (kiểm bằng `document.fonts.check` và hiển thị mẫu "Ắ ằ ẳ ẵ ặ Ố ồ ổ ỗ ộ Ư ừ ử ữ ự Đ đ" không rơi về font dự phòng); bản tối thiểu gồm hai độ đậm 400 và 700 (thêm 500 nếu dùng). File font phải có nguồn và giấy phép ghi trong `client/public/fonts/README.md`.
- **AC-ALL-06.7 (Happy):** Given chủ đề Sáng và chủ đề Tối; When đo tương phản WCAG ở mọi cặp chữ/nền thật sự dùng (tính từ `brand.css` bằng test, và đo `getComputedStyle` trên trình duyệt thật ở mọi trang); Then chữ thường ≥ 4,5:1, chữ lớn (từ 24px, hoặc từ 18,66px đậm) và thành phần giao diện (viền ô nhập, biểu tượng, vòng focus) ≥ 3:1, ở **cả hai** chủ đề. Số đã đo (03/11/2026): sáng đỏ/trắng 8,81, xanh/trắng 7,80, chữ `#1E2A3F`/trắng 14,40; tối đỏ nhạt/nền 6,08, vàng/nền 8,96, xanh nhạt/nền 7,97, chữ/nền 14,88.
- **AC-ALL-06.8 (Edge):** Given màu vàng `#DFB240` và xanh nhạt `#8FAEEA`; When dùng trong giao diện; Then vàng (vai trò `highlight`) **chỉ làm nền nhấn hoặc dòng được chọn, luôn kèm chữ `#1E2A3F`** (7,26:1), **không** làm chữ (1,98:1 trên trắng) và **không** làm nền cho chữ trắng; ở chế độ tối, nền xanh nhạt (`primary`) dùng chữ nền tối `#101826` (7,97:1), **không** dùng chữ trắng (2,23:1); đỏ nhạt tối (`accent`) dùng chữ `#101826` (6,08:1). Test tĩnh: không có `text-highlight`; mọi `bg-highlight` đi kèm `text-highlight-fg`; cặp `*-fg` trong `brand.css` thỏa `AC-ALL-06.7`.
- **AC-ALL-06.9 (Happy):** Given logo Trường Đại học Lạc Hồng, bốn file PNG nền trong suốt cắt sát ở `client/public/brand/` (`logo-lhu-ngang.png` và `logo-lhu-doc.png` bản màu; `logo-lhu-ngang-trang.png` và `logo-lhu-doc-trang.png` bản trắng đơn sắc); When mở Header (sau đăng nhập) và màn Đăng nhập; Then logo đặt **thẳng lên nền** Header hoặc trang, **không có ô nền trắng, viền hay khung đỡ**; chế độ Sáng dùng bản màu, chế độ Tối dùng bản trắng, và mỗi lần chỉ tải đúng ảnh của chủ đề đang dùng; có `width` và `height` khai báo (không nhảy bố cục), kích thước theo điểm gãy (bản ngang ở màn rộng, thu nhỏ hoặc bản dọc ở màn hẹp), thuộc tính `alt` **đúng ngôn ngữ đang chọn** lấy từ từ điển (`vi` và `en` cùng bộ khóa), và không chặn nút hay chữ khác ở 375px.
- **AC-ALL-06.10 (Happy):** Given mức cảnh báo CRITICAL, WARNING, BALANCED, OVERSTOCK, NO_DEMAND; When hiển thị badge ở Bảng điều khiển, Vị thế, Kế hoạch giao, Đề nghị mua; Then badge **chỉ dùng ba màu thương hiệu cộng xám trung tính** (chủ dự án chốt thêm 03/11/2026, thay cho bộ màu ngữ nghĩa riêng), qua các vai `level-critical`, `level-warning`, `level-balanced`, `level-overstock`, `level-none` trong `brand.css`, mỗi vai trỏ về màu gốc (đổi quy ước sau này chỉ sửa một chỗ). Ánh xạ mặc định: CRITICAL = đỏ (vai `accent`), WARNING = vàng (vai `highlight`, chữ `#1E2A3F`), BALANCED = xanh (vai `primary`), NO_DEMAND = xám trung tính, OVERSTOCK = xanh kiểu **viền** (không tô nền) kèm biểu tượng riêng; ánh xạ cụ thể do chủ dự án duyệt lại bằng ảnh ở M3. Năm mức phải phân biệt được **không chỉ bằng màu**: mỗi badge luôn có nhãn chữ (theo ngôn ngữ đang chọn) **và** một biểu tượng/ký hiệu hình dạng khác nhau; tương phản chữ/nền ≥ 4,5:1 ở cả hai chủ đề (đo bằng JavaScript; cấm chữ trắng trên vàng hoặc trên `#8FAEEA`); bo góc 4px, không viên thuốc. Vì đỏ cũng là `accent` của sidebar, **`accent` ngoài badge chỉ dùng cho chỉ báo chọn/nhận diện (vạch, viền, chữ nhỏ), không tô nền nút hành động**, để không lẫn với CRITICAL.
- **AC-ALL-06.11 (Edge):** Given Tailwind 4; When xem cấu hình; Then màu và bo góc được khai báo bằng CSS (`@theme` trong `brand.css`/`index.css`), **không có** `tailwind.config.js` hay `.ts`; biến thể `dark:` vẫn chạy theo lớp `dark` (dòng `@custom-variant dark` ở `index.css` còn nguyên); `client/package.json` không thêm thư viện nào (cả `dependencies` lẫn `devDependencies`) so với `dev` lúc bắt đầu M1.
- **AC-ALL-06.12 (Happy):** Given mỗi mốc M1 → M4 đã xong; When chạy `npm test` ở `server/` và `tsc -b` + `vite build` ở `client/`; Then xanh, gồm `noHardcodedVietnamese`, `i18nMessages`, `clientTokenStorage`; And When duyệt bằng trình duyệt thật; Then **không hồi quy**: mọi chữ mới có đủ `vi` và `en`, `localStorage` chỉ đúng hai khóa `premixtrack_language` và `premixtrack_theme`, lớp `dark` đặt trước khi vẽ (không nháy), số liệu Vị thế, Bảng điều khiển, Đề nghị mua khớp API trước và sau, phân trang (Tất cả, 50, 20, 10), sắp xếp, lọc, tìm kiếm của mọi danh sách hoạt động như cũ, không đổi hành vi màn hình, API hay quyền.
- **AC-ALL-06.13 (Happy):** Given mỗi mốc M1 → M4; When bàn giao PR; Then đính kèm kết quả kiểm bằng **trình duyệt thật** theo ma trận trang × {VI, EN} × {Sáng, Tối} × {375×812, 768×1024, 1280×800} (phạm vi trang của mốc ghi ở `docs/plans/TASK-UI-BRAND-plan.md` mục 5): `scrollWidth ≤ clientWidth` (không cuộn ngang), đo tương phản bằng JavaScript trên các phần tử chữ, không lỗi console, ảnh lưu `docs/playwright-mcp`; chủ dự án duyệt mốc này rồi mới sang mốc sau. Phần chưa chạy được ghi `NOT_RUN` kèm lý do.
- **AC-ALL-06.14 (Happy):** Given hộp thoại dùng chung (`ui/Dialog.tsx`, kể cả hộp Đổi mật khẩu); When mở bằng nút rồi thao tác bằng bàn phím; Then focus vào hộp thoại khi mở (giữ ô nhập có `autoFocus`), Tab/Shift+Tab xoay vòng trong hộp thoại, **Esc đóng**, đóng xong focus về đúng nút đã mở và vòng focus thấy rõ; tiêu đề hộp thoại dùng `SectionTitle` và gắn `aria-labelledby`; lỗi báo sớm gắn vào đúng ô nhập bằng `aria-describedby` + `aria-invalid` (viền `danger`). Có nút đóng "×" ở góc tiêu đề (nhãn theo ngôn ngữ, ≥ 40px dưới 768px); khi mở, trang nền **khóa cuộn** và chỉ gỡ khi hộp cuối cùng đóng; với hộp lồng nhau **Esc chỉ đóng hộp trên cùng**. **Quyết định (chủ dự án, 04/11/2026): bấm lớp phủ KHÔNG đóng hộp thoại**, để không mất dữ liệu đang nhập. Hộp nào tự dựng nút Hủy/Đóng riêng vẫn giữ nguyên. Trang Đăng nhập dùng `Card`/`Field`/`Input`/`Button`, lỗi đăng nhập gắn ô mật khẩu. Hành vi và chữ của hộp Đổi mật khẩu không đổi.
- **AC-ALL-06.15 (Happy):** Given Button (chính xanh đặc, phụ viền xanh, trơn, nguy hiểm), ô nhập/chọn/văn bản, thẻ và bảng dùng chung; When xem ở Sáng và Tối, 375px và 1280px; Then chỉ dùng tên vai trò (`bg-primary`, `border-line-strong`…), có đủ trạng thái hover, `focus-visible`, disabled, loading (khóa nút, `aria-busy`) và lỗi (ô nhập), vùng chạm nút/ô nhập ≥ 40px ở màn dưới 768px, không nút nào tô nền bằng `accent` (đỏ) hay `highlight` (vàng); thẻ phẳng viền `line` với dải nền xanh nhạt 5% (`primary-soft`) cho phần đầu; bảng có tiêu đề nền xanh nhạt chữ xanh, hàng chẵn nền nhạt, hàng rê chuột rõ, và **giữ nguyên** phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm kiếm; chữ của nút, ô nhập, tiêu đề bảng đạt ≥ 4,5:1 ở cả hai chủ đề (nút bị vô hiệu hóa được miễn theo WCAG).
- **AC-ALL-06.16 (Happy):** Given nhóm trang vị thế (Bảng điều khiển, Vị thế và chi tiết, Tồn bị khóa, Kế hoạch giao, Đề nghị mua, Điều chuyển và chi tiết, kể cả các component phụ và hộp thoại của chúng); When xem ở Sáng và Tối, VI và EN, 375px, 768px và 1280px; Then chỉ dùng tên vai trò của `brand.css` (không lớp màu thô, không mã màu, không bo lớn, không bóng), đầu trang dùng `PageHeader` (vạch xanh `primary` bên trái), mỗi thẻ/khối chính dùng `Card` có `SectionTitle` trên dải nền xanh nhạt (`primary-soft`), bộ lọc và ô nhập dùng `Field`/`Input`/`Select`/`Textarea`, nút dùng `Button`; chip trạng thái dùng vai ngữ nghĩa (cờ vấn đề = `warning`, cờ chỉ để biết = `info`, đã nhận/thành công = `success`) hoặc vai thương hiệu, chip "nháp" của lưới kế hoạch dùng vai nhấn `highlight` kèm chữ `highlight-fg`; chữ đạt ≥ 4,5:1 ở cả hai chủ đề (đo bằng trình duyệt, 0 phần tử dưới ngưỡng, không tính nút vô hiệu hóa), không còn màu tím hay đỏ sẫm cũ ở Dashboard Tối; phân trang Tất cả/50/20/10, sắp xếp, tìm kiếm, lọc **giữ nguyên**.
- **AC-ALL-06.17 (Happy):** Given Bảng điều khiển; When xem ô tổng quan theo mức, ô bản đồ nhiệt (ma trận nguyên liệu × nhà máy) và chú giải; Then **mỗi ô** có biểu tượng SVG riêng của mức (cùng bộ với `LevelBadge`) bên cạnh nhãn chữ, màu và số (không phân biệt chỉ bằng màu), màu khớp bảng mapping badge đã duyệt (Nguy cấp = đỏ thương hiệu đặc; Cảnh báo = vàng chữ `#1E2A3F`; Cân đối = xanh đặc; Tồn dư = viền xanh; Không nhu cầu = xám), chú giải có đủ năm hình biểu tượng.
Nguồn: `docs/lich-su/tien-do-lich-su.md` mục 3z5 (yêu cầu chủ dự án 03/11/2026); đặc tả 9, 11; Q-060; `AC-ALL-04.7`, `AC-ALL-05.x` (giữ nguyên).

#### US-ALL-07: Khung điều hướng sidebar và header · `ĐÃ CÓ` (M2, nhánh `feat/b25-ui-khung`, 03/11/2026, chờ duyệt PR) (Q-060; Gói module `docs/modules/M13-giao-dien-thuong-hieu.md`; mốc M2)
**As a** người dùng (mọi vai trò), **I want to** điều hướng bằng thanh bên (sidebar) theo quyền của tôi và một header gọn có logo, **So that** tôi tới đúng màn hình nhanh trên cả máy tính lẫn điện thoại mà không phải cuộn menu ngang.
Không có BR; đặc tả mục 9 (dòng "Khung: thanh trên, menu trái (đầy đủ / chỉ biểu tượng / ẩn)") và 11. Không cần mã quyền mới: mục menu giữ đúng mã `*.view` hiện có (`layout/AppLayout.tsx`, `MENU`); không chạm ma trận quyền, SP, schema, API. Ý tưởng tham khảo (không chép) từ `Sidebar.tsx` của bản FE.
- **AC-ALL-07.1 (Happy):** Given người dùng đã đăng nhập với một trong bốn vai trò; When xem sidebar; Then chỉ hiện các mục mà `can(user, permission)` cho phép, **đúng tập mục và thứ tự của `MENU` hiện tại** (12 mục theo khóa `t.layout.menu`: Bảng điều khiển, Vị thế, Tồn bị khóa, Kế hoạch giao, Đề nghị mua, Danh mục, Nạp dữ liệu, Điều chuyển, Tài khoản, Phân quyền, Nhật ký, Tài khoản của tôi; mục cuối `home` không cần quyền nên luôn hiện); có thể chia **nhóm có tiêu đề** như bản FE (đề xuất ở M13 mục 3; chưa chốt, xem kế hoạch mục 9) nhưng không thêm, bớt mục; thứ tự giữ nguyên, **trừ** "Điều chuyển" chuyển sang nhóm Kế hoạch, nằm liền sau "Đề nghị mua" (chủ dự án duyệt 04/11/2026; route và quyền giữ nguyên); số mục mỗi vai trò **bằng số trước khi đổi** (QA T4 ghi 12/9/7/7 cho bốn vai trò; M2 đo lại bằng tài khoản thật trước khi sửa để làm đáp án); mỗi mục có biểu tượng và nhãn lấy từ `t.layout.menu` (VI/EN).
- **AC-ALL-07.2 (Happy):** Given Header sau đăng nhập; When xem ở 375×812, 768×1024 và 1280×800; Then Header chính theo chủ đề (**nền trắng `#FFFFFF` ở Sáng, nền tối `#101826` ở Tối**; logo đặt thẳng lên nền Header, không ô đỡ, bản màu ở Sáng và bản trắng ở Tối, xem `AC-ALL-06.9`), viền dưới mảnh `line` (không còn vạch `accent` 3px: thanh tiện ích xanh đã mang nhận diện, vạch đỏ là thừa và dễ lẫn mức CRITICAL), có logo LHU, tên hệ thống (từ 768px), "Đổi mật khẩu" và "Đăng xuất" hoạt động như cũ; từ 768px tên người dùng, vai trò và cụm VI/EN + sáng/tối nằm ở **thanh tiện ích** (`AC-ALL-07.13`; *đã bị `AC-LAY-02.1` thay, vị trí cụm hiện theo `AC-LAY-06.1`*); **dưới 768px** không có thanh tiện ích, cụm VI/EN + sáng/tối, tên và vai trò nằm trong menu tài khoản; dưới 1024px "Đổi mật khẩu" và "Đăng xuất" cũng nằm trong menu tài khoản.
- **AC-ALL-07.3 (Happy):** Given sidebar; When mở ở các độ rộng khác nhau; Then ≥ 1024px sidebar **mở rộng** (biểu tượng + nhãn) theo mặc định, 768–1023px **chỉ biểu tượng** (nhãn nằm trong `title` và `aria-label`), dưới 768px **ẩn** và thay bằng ngăn kéo (`AC-ALL-07.5`); nội dung chính chiếm phần còn lại, không bị che, không cuộn ngang trang.
- **AC-ALL-07.4 (Happy):** Given sidebar ở ≥ 768px; When bấm nút thu gọn/mở rộng; Then chuyển giữa "đầy đủ" và "chỉ biểu tượng" ngay, nội dung chính co giãn theo, nút có `aria-label` theo ngôn ngữ và `aria-expanded`. **Cập nhật 08/11/2026: nút này và việc nhớ trạng thái do `AC-LAY-01.x` thay thế** (ba trạng thái, nút ở thanh trên, nhớ theo người dùng); phần "chỉ giữ trong phiên" của dòng này không còn hiệu lực.
- **AC-ALL-07.5 (Happy):** Given màn dưới 768px (375×812); When bấm nút menu ở Header; Then sidebar mở thành **ngăn kéo** từ bên trái đè lên nội dung với lớp phủ mờ; ngăn kéo đóng khi bấm lớp phủ, bấm Esc, bấm nút đóng, hoặc chọn một mục (và điều hướng); khi mở: tiêu điểm bàn phím chuyển vào ngăn kéo và **không thoát ra ngoài** khi Tab, trang nền không cuộn; khi đóng: tiêu điểm trả về nút menu.
- **AC-ALL-07.6 (Happy):** Given Header ở 375×812 trong cả VI, EN, Sáng và Tối; When đo; Then Header chiếm **đúng 1 hàng** (tất cả phần tử cùng một dòng, chiều cao không quá 64px), không cuộn ngang trang, mọi nút (menu, tài khoản) có vùng chạm ≥ 40px, và cụm VI/EN + sáng/tối nằm trong ngăn kéo (`AC-LAY-06.1`) cũng có vùng chạm ≥ 40px (*đổi theo yêu cầu chủ dự án 10/11/2026*); thay cho 2 hàng (113px) hiện tại.
- **AC-ALL-07.7 (Happy):** Given một mục sidebar; When là trang hiện tại; Then mục có `aria-current="page"`, nền nhấn và dấu nhận diện màu `accent` (đỏ) cạnh mục, chữ đạt `AC-ALL-06.7`; mục đang rê chuột hoặc có tiêu điểm hiển thị khác mục thường (không chỉ bằng màu) và vòng focus màu `primary` thấy rõ (≥ 3:1) trên cả hai chủ đề.
- **AC-ALL-07.8 (Happy):** Given bàn phím và trình đọc màn hình; When thao tác; Then sidebar là `<nav>` có `aria-label` theo ngôn ngữ; Tab/Shift+Tab đi qua các mục theo thứ tự hiển thị, Enter mở mục; nút menu có `aria-expanded` và `aria-controls` trỏ ngăn kéo; biểu tượng trang trí có `aria-hidden`; nút thu gọn đọc được trạng thái; không có phần tử bấm được mà không có tên truy cập.
- **AC-ALL-07.9 (Security):** Given người dùng không có quyền một mục; When mở thẳng đường dẫn của mục đó; Then vẫn ra trang "không có quyền" (không gọi API dữ liệu) như hiện nay (`RouteGuards`), và server vẫn kiểm quyền; việc ẩn mục ở sidebar chỉ để tiện (đặc tả 9). Không thêm mã quyền, không đổi `RouteGuards.tsx` ngoài bố cục.
- **AC-ALL-07.10 (Happy):** Given khung mới; When dùng như trước; Then đăng xuất, đổi mật khẩu (hộp thoại, thông báo "Đã đổi mật khẩu"), đổi VI/EN, đổi sáng/tối, chuyển trang, giữ nguyên trạng thái ô lọc khi đổi ngôn ngữ hay chủ đề (0 request thừa), phiên khôi phục sau F5 đều như trước; `localStorage` vẫn chỉ hai khóa; nhãn menu có đủ `vi` và `en` (`noHardcodedVietnamese`, `i18nMessages` xanh).
- **AC-ALL-07.11 (Edge):** Given nhãn tiếng Anh dài, tên người dùng và vai trò dài, hoặc màn thấp (375×667) với 12 mục; When hiển thị sidebar và Header; Then không tràn, không che nhau, chữ dài được cắt có `title` hoặc xuống dòng trong khung của nó; danh sách mục cuộn **dọc trong khung sidebar** khi không đủ chỗ, trang không cuộn ngang.
- **AC-ALL-07.12 (Edge):** Given ngăn kéo đang mở; When đổi kích thước cửa sổ vượt 768px, xoay màn hình, hoặc đổi trang bằng nút Back của trình duyệt; Then ngăn kéo tự đóng, khóa cuộn trang được gỡ, tiêu điểm không kẹt; không để lớp phủ che nội dung.
- **AC-ALL-07.13 (Happy):** Given màn từ 768px; When xem Header; Then phía trên Header chính có **thanh tiện ích** cao 36px, nền xanh vai `utility-bar` (Sáng = `primary` `#274F9D`; Tối = xanh sẫm suy từ `primary` tối bằng `color-mix` trên nền tối, không phải xanh nhạt), chữ vai `utility-bar-fg` nhỏ, canh phải, chứa tên người dùng, vai trò và cụm VI/EN + sáng/tối (*đã bị `AC-LAY-02.1` thay; vị trí cụm hiện theo `AC-LAY-06.1`*); chữ/nút trên thanh ≥ 4,5:1 ở cả hai chủ đề (nút đang chọn đảo màu: nền `utility-bar-fg`, chữ `utility-bar`); **dưới 768px không có thanh này** và Header vẫn đúng một hàng 56px (`AC-ALL-07.6`); sidebar nằm dưới thanh, ngăn kéo không bị ảnh hưởng. Màu chỉ qua token ở `brand.css`.
- **AC-ALL-07.14 (Happy):** Given thành phần `SectionTitle` (`layout/SectionTitle.tsx`); When dùng làm tiêu đề mục; Then chữ `primary` (Sáng `#274F9D`, Tối `#8FAEEA`), đậm, in hoa, có ô vuông đặc 8px góc 4px màu `primary` phía trước (trang trí, `aria-hidden`), màu chỉ qua token; M2 mới dùng ở trang "Tài khoản của tôi" (`/home`) để minh họa, các trang khác chuyển ở M3/M4. Điểm nhấn vàng chỉ ở dạng nhỏ (ô 8px ở mục sidebar đang chọn, nền `highlight` kèm chữ `highlight-fg`), **không** làm chữ hay biểu tượng trên nền trắng (1,98:1, `AC-ALL-06.8`).
- **AC-ALL-07.15 (Edge):** Given nhóm trang vị thế ở 375×812; When thao tác bằng cảm ứng; Then tab (Đề nghị mua), chip cờ dữ liệu và ô bản đồ nhiệt (Dashboard), liên kết "quay lại", **liên kết trong ô bảng** (Mã NL ở Vị thế, Số TO ở Điều chuyển và ở chi tiết vị thế; vùng chạm 40px bằng `min-h-10` cộng lề âm nên hàng bảng chỉ cao thêm khoảng 3px), hộp chọn dòng của bảng, nút chỉ có biểu tượng (‹ ›) và tiêu đề cột sắp xếp đạt vùng chạm ≥ 40px (bằng đệm, không làm vỡ bố cục; liên kết nằm giữa câu văn được miễn theo WCAG); bảng cuộn ngang **trong khung bảng**, trang không cuộn ngang (`scrollWidth` ≤ `innerWidth`).
- **AC-ALL-06.18 (Happy):** Given nhóm trang quản trị (Tài khoản, Phân quyền, Nhật ký, Danh mục và 6 tab, Nạp dữ liệu và 4 tab, Tài khoản của tôi, trang 403 và 404, kể cả hộp thoại); When xem ở Sáng và Tối, VI và EN, 375px, 768px và 1280px; Then chỉ dùng tên vai trò của `brand.css` (không lớp màu thô, không `dark:` ghép tay, không mã màu, không bo lớn, không bóng), đầu trang dùng `PageHeader`, mỗi khối chính dùng `Card` có `SectionTitle`, bộ lọc, ô nhập dùng `Field` (nhãn `htmlFor`, `aria-describedby`, `aria-invalid`), nút dùng `Button`; chữ đạt ≥ 4,5:1 ở cả hai chủ đề (đo bằng trình duyệt, 0 phần tử dưới ngưỡng, không tính nút vô hiệu hóa); phân trang, sắp xếp, tìm kiếm, lọc **giữ nguyên**, không đổi nghiệp vụ, API, quyền, thứ tự menu.
- **AC-ALL-06.19 (Happy):** Given Danh mục, Nạp dữ liệu, Đề nghị mua, Phân quyền; When dùng tab; Then cùng một component `ui/Tabs` (role `tablist`/`tab`/`tabpanel`, chỉ tab đang chọn nằm trong thứ tự Tab, mũi tên ← → quay vòng, Home/End về hai đầu, vùng chạm 40px ở 375px, tab chọn có gạch chân và chữ đậm); chip trạng thái (Hoạt động/Khóa, kết quả nhật ký, vai hệ thống, chưa gán nhà máy) dùng `ui/StatusChip` với vai ngữ nghĩa hoặc trung tính, luôn có **nhãn chữ và biểu tượng riêng từng tông** (không phân biệt chỉ bằng màu).
- **AC-ALL-06.20 (Edge):** Given ma trận quyền × vai (`/roles`, tab Ma trận quyền); When xem ở 375px; Then ô cấp quyền có dấu tích SVG, ô không cấp có gạch ngang, kèm nhãn chữ `sr-only` (đọc được bằng trình đọc màn hình); cột quyền dính bên trái (`sticky`), bảng cuộn ngang **trong khung** (vùng `region` có nhãn, focus được bằng bàn phím), trang không cuộn ngang; tương phản ≥ 4,5:1 ở Sáng và Tối.
- **AC-ALL-06.21 (Happy):** Given toàn `client/src`; When quét tĩnh; Then **không còn** lớp màu thô (`slate-`, `sky-`, `amber-`, `violet-`, `emerald-`, `red-`, `bg-white`, `text-white`…), `shadow`, `rounded-(lg|xl|full)`, mã màu ngoài `brand.css`; danh sách miễn trừ của hai test rỗng; `brand.css` không còn ghi đè thang `slate`/`sky` của Tailwind.
- **AC-ALL-06.22 (Edge):** Given trang đăng nhập; When đổi chủ đề Sáng/Tối (logo dọc cao 146px / 115px); Then khung logo cao cố định 146px, ảnh căn giữa (`object-contain`), vị trí form không đổi ở 1280, 768 và 375px.
- **AC-ALL-06.23 (Happy):** Given `/users` ở 1280×800, VI và EN; When xem bảng Tài khoản; Then đủ cột kể cả Thao tác mà không cuộn ngang trong khung (nhóm nút bọc dòng); ở 375px vẫn cuộn ngang trong khung, trang không cuộn ngang.
- **AC-ALL-06.24 (Edge):** Given Danh mục (Nguyên liệu, Nhà cung cấp); When xem nhãn cột và bộ lọc Category, Vendor Group; Then chữ lấy từ i18n (không viết cứng); VI và EN hiện thuật ngữ Master Data "Category", "Vendor Group" (giữ như Vị thế, Bảng điều khiển; Q chờ chủ dự án chọn tên tiếng Việt).
- **AC-ALL-06.25 (Edge):** Given mọi hộp thoại (ví dụ Tạo tài khoản); When mở ở 375, 768, 1280px; Then thanh tiêu đề dính nằm sát mép trên hộp, ô đầu cách thanh tiêu đề ≥ 8px (đo 16px), nút × 40×40px ở mọi độ rộng.
- **AC-ALL-06.26 (Happy):** Given Tồn bị khóa và Điều chuyển (danh sách TO, chi tiết TO); When mở trang; Then thanh tìm + lọc nằm trong `FilterCard` (một hàng ≥ 1280 px, gập "Bộ lọc (n)" < 640 px), bảng có nút "Cột", ô mã NL gộp chip nhà máy + mã + tên (tên một dòng, tooltip đủ tên), dòng bảng ≤ 56 px ở 1280/1536 px (≤ 57 px ở 375 px do vùng chạm ≥ 40 px), bảng vừa khung 1280 px, không cuộn ngang trang ở 375 px; hành vi khóa, mở khóa, lọc, sắp xếp, phân trang giữ nguyên.
- **AC-ALL-07.16 (Edge):** Given nhóm trang quản trị ở 375×812; When thao tác bằng cảm ứng; Then tab, nút hàng bảng, liên kết số lỗi trong ô bảng (Lịch sử nạp), hộp chọn quyền, nút "chọn cả nhóm", ô chọn file và liên kết "quay lại" ở 403/404 đạt vùng chạm ≥ 40px; bảng cuộn ngang trong khung, trang không cuộn ngang (`scrollWidth` ≤ `innerWidth`).
- **AC-ALL-07.17 (Happy):** Given một trang có phần tử dính (`sticky`: bảng, lưới, thanh lọc, tiêu đề) và popover, menu "⋯", ngăn kéo menu, panel chi tiết (`Drawer`) hoặc hộp thoại (`Dialog`) đang mở, kể cả hộp xác nhận mở từ trong panel; When mở và thao tác ở 375, 768 và 1280px; Then hộp thoại và panel nằm **trên** mọi phần tử dính (phần tử ở đầu, giữa và cuối hộp đều là của hộp, không bị thanh dính che); thang chốt: sticky ≤ z-30, popover/menu z-40, ngăn kéo menu và Drawer z-50, Dialog z-[60]; thanh lọc Kế hoạch giao giữ z-30. Không đổi bố cục, màu, kích thước.
Nguồn: `docs/lich-su/tien-do-lich-su.md` mục 3z5; đặc tả 9; Q-060; `AC-ALL-05.6` (siết thành `AC-ALL-07.6`); ảnh trang LHU do chủ dự án gửi 03/11/2026 làm chuẩn phân bổ màu (thanh tiện ích xanh, header trắng, tiêu đề mục xanh có ô vuông, vàng chỉ nhấn nhỏ).

#### US-LAY-01: Thanh bên ba trạng thái (đầy đủ, dải biểu tượng, ẩn) · `ĐÃ CÓ` (nhánh `claude/ui-sidebar-rail-088ece`, 08/11/2026, chờ duyệt PR) (yêu cầu chủ dự án 08/11/2026, theo trang mẫu `premix.dangbacnam.site`)
**As a** người dùng (mọi vai trò) trên máy tính, **I want to** thu thanh bên trái thành dải biểu tượng hoặc ẩn hẳn bằng một nút ở thanh trên, **So that** bảng dữ liệu rộng có thêm chỗ mà tôi vẫn chuyển trang nhanh, và lựa chọn được nhớ cho lần sau.
Không có BR; không đổi mục menu, mã quyền, route, SP, schema, API (`AC-ALL-07.1`, `.9` giữ nguyên). Điểm gãy giữ như `AC-ALL-07.3`: dưới 768px vẫn là ngăn kéo (`AC-ALL-07.5`); các AC bên dưới áp dụng từ 768px.
- **AC-LAY-01.1 (Happy):** Given màn từ 768px; When xem thanh trên (header); Then có **một nút** đặt ở đầu header (trước logo), bấm để xoay vòng **đầy đủ → dải biểu tượng → ẩn → đầy đủ**; nút có `aria-label` và `title` nói việc sẽ xảy ra khi bấm (VI/EN: "Thu gọn thanh bên thành biểu tượng" / "Ẩn thanh bên" / "Hiện thanh bên"), `aria-expanded` = thanh bên đang đầy đủ, `aria-controls` trỏ thanh bên; nút cũ ở chân thanh bên bỏ.
- **AC-LAY-01.2 (Happy):** Given thanh bên; When đổi trạng thái; Then bề rộng là **256px** (đầy đủ), **80px** (dải biểu tượng), **0** (ẩn; mọi phần tử bên trong không nhận tiêu điểm, `inert`); bề rộng chuyển trong **200ms** `ease-in-out` và **tắt hẳn khi người dùng chọn giảm chuyển động** (`prefers-reduced-motion`).
- **AC-LAY-01.3 (Happy):** Given dải biểu tượng; When xem và dùng bàn phím; Then mỗi mục là ô bo góc nhỏ **45×42px** chỉ có biểu tượng; mục đang chọn có `aria-current="page"`, nền nhạt và biểu tượng màu `primary` (không dùng bo lớn, theo `AC-ALL-06.21`); **mọi mục** (kể cả mục mở tab mới) có `aria-label` và `title` là tên mục; tiêu đề nhóm đổi thành đường kẻ mảnh; mục ẩn theo quyền vẫn ẩn.
- **AC-LAY-01.4 (Happy):** Given bất kỳ trạng thái; When xem nội dung; Then `main` co giãn theo phần còn lại (`min-w-0`, kết hợp `AC-POS-01.12`), bảng cuộn ngang trong chính nó, trang không tràn ngang; khi ẩn, nội dung chiếm toàn bề ngang.
- **AC-LAY-01.5 (Security):** Given người dùng đã chọn một trạng thái; When tải lại trang hoặc đăng nhập lại cùng tài khoản; Then trạng thái được khôi phục từ `localStorage` khóa `premixtrack_sidebar:u<mã người dùng>` (giá trị `full`, `rail` hoặc `hidden`, không phải token hay dữ liệu cá nhân); tài khoản khác không lẫn; chưa có lựa chọn → mặc định theo độ rộng như `AC-ALL-07.3` (≥1024px đầy đủ, 768–1023px dải biểu tượng); kho bị chặn, đầy hoặc giá trị hỏng **không gây lỗi** (dùng mặc định, lựa chọn vẫn đổi được trong phiên). Chỉ `client/src/layout/sidebar/` được ghi khóa này (`AC-ALL-04.7`, bổ sung).
- **AC-LAY-01.6 (Happy):** Given ngôn ngữ VI hoặc EN; When xem nhãn nút; Then ba nhãn có đủ ở hai ngôn ngữ (`unit/i18nMessages.test.ts` giữ cân bằng khóa).

#### US-LAY-02: Thanh trên gộp, breadcrumb, menu người dùng · `ĐÃ CÓ` (nhánh `claude/ui-thanh-tren-da5439`, 08/11/2026, chờ duyệt PR) (yêu cầu chủ dự án 08/11/2026, theo mẫu khung đã duyệt)
**As a** người dùng (mọi vai trò), **I want to** thấy một thanh trên mỏng có đường dẫn vị trí và menu tài khoản, logo nằm ở đầu thanh bên, **So that** vùng nội dung được thêm chỗ và tôi luôn biết mình đang ở trang nào.
Không có BR; không đổi mục menu, mã quyền, route, SP, schema, API. **Không làm** ô tìm nhanh (Ctrl K), nút toàn màn hình, nút "Xuất Excel" có trong mẫu (ngoài đặc tả, G6). Thay `AC-ALL-07.13` (thanh xanh tiện ích + header 56px) và phần "nút Đổi mật khẩu/Đăng xuất trên header" của `AC-ALL-07.3`.
- **AC-LAY-02.1 (Happy):** Given màn từ 768px; When xem đầu trang; Then chỉ **một thanh trên cao 52px** (thay thanh xanh 36px + header 56px, nhẹ hơn khoảng 40px): bên trái nút thanh bên (`AC-LAY-01.1`) và **breadcrumb** "Nhóm › Trang" (ví dụ "Theo dõi › Vị thế") dựng từ `MENU` bằng hàm thuần `buildBreadcrumb` (không khai báo lặp); mỗi mục menu (trừ trang ngoài như Tài liệu API) có breadcrumb; đường dẫn con khớp mục cha; đường dẫn không có trong menu thì không hiện breadcrumb.
- **AC-LAY-02.2 (Edge):** Given breadcrumb; When dùng bàn phím, đọc màn hình và thu hẹp dưới 900px; Then là `<nav aria-label>` + `<ol>`, trang cuối `aria-current="page"`, cấp trước là liên kết khi có route (nhóm không có route nên là chữ); dưới 900px chỉ còn tên trang.
- **AC-LAY-02.3 (Happy):** Given thanh bên; When xem đầu thanh bên; Then khối logo LHU + "PremixTrack" cao 52px, kẻ dưới thẳng hàng với thanh trên; dải biểu tượng chỉ còn logo đứng thu nhỏ; ngăn kéo (dưới 768px) có cùng khối logo cạnh nút đóng; thanh bên ẩn thì logo ngang thu nhỏ đi theo ở thanh trên. Không thêm ảnh mới (cùng bốn PNG của `AC-ALL-06.9`); mục theo quyền giữ nguyên; link "Tài liệu API" đã chuyển sang menu người dùng (`AC-LAY-02.6`).
- **AC-LAY-02.4 (Happy):** Given người dùng đã đăng nhập; When xem bên phải thanh trên; Then có menu người dùng: avatar tròn chữ cái đầu (+ tên và vai trò từ 1024px; dưới đó chỉ avatar), bấm mở popover có **Đổi mật khẩu**, **Tài liệu API** (chỉ khi có quyền, `AC-LAY-02.6`) và **Đăng xuất**. Cụm VI/EN + sáng/tối **không còn** ở thanh trên hay trong popover; nằm ở chân thanh bên (`AC-LAY-06.1`). *Đổi hành vi theo yêu cầu chủ dự án 10/11/2026; trước đây: ở thanh trên từ 1024px, dưới 1024px trong popover.*
- **AC-LAY-02.5 (Security):** Given popover người dùng; When thao tác bàn phím và chuột; Then nút mở có `aria-haspopup="true"`, `aria-expanded`, `aria-controls`; Esc đóng và trả tiêu điểm về nút; bấm ra ngoài đóng; chọn Đổi mật khẩu thì đóng popover rồi mở hộp thoại. Màu theo token (sáng/tối), không mã màu mới; avatar dùng `rounded-[50%]` (tròn theo mẫu đã duyệt, không dùng `rounded-full` vì `AC-ALL-06.21`).
- **AC-LAY-02.6 (Happy):** Given popover người dùng; When mở; Then ba dòng theo thứ tự **Đổi mật khẩu** (icon chìa khóa) → **Tài liệu API** (icon mã, EN "API docs") → **Đăng xuất** (chữ đỏ `text-danger`, kẻ mảnh phía trên). Dòng Tài liệu API là liên kết mở `/api/docs` ở tab mới (`target="_blank"`, `rel="noopener noreferrer"`, `aria-label` kèm "mở ở tab mới"), chỉ hiện khi có `api-docs.view` (không có thì còn hai dòng); thanh bên (đầy đủ, dải biểu tượng, ngăn kéo) không còn mục này, nhóm Quản trị giữ Tài khoản, Phân quyền, Nhật ký. Không đổi route, quyền, Basic Auth của `/api/docs`. Bàn phím: Tab đi qua ba dòng theo thứ tự; Esc/bấm ngoài đóng (`AC-LAY-02.5`).
- **AC-LAY-03.1 (Happy):** Given màn từ 768px (có thanh bên); When cuộn trang xuống; Then thanh bên **đứng yên** (`aside` `sticky top-0 h-dvh self-start`, `top` = 0, cao đúng khung nhìn) ở cả ba trạng thái; thanh trên, bảng, hàng dính, hộp thoại không đổi (cuộn vẫn là cuộn cửa sổ, không thêm thanh cuộn).
- **AC-LAY-03.2 (Edge):** Given cửa sổ thấp hơn danh sách mục; When xem thanh bên; Then khối logo vẫn thấy ở đầu và chỉ danh sách mục (`nav`) có thanh cuộn dọc riêng. Dưới 768px vẫn là ngăn kéo cố định + lớp phủ (không đổi).
- **AC-LAY-05.1 (Happy):** Given trang dài ở mọi cỡ màn hình (1536px, 375px); When cuộn nội dung; Then thanh trên (nút thanh bên/menu, breadcrumb, menu người dùng; VI/EN và sáng/tối đã chuyển xuống chân thanh bên theo `AC-LAY-06.1`) **đứng yên ở đầu khung nhìn** (`sticky top-0`, cao 52px, nền đặc `bg-surface`, viền dưới mảnh, không để nội dung lòi qua); lớp z-40 (tầng menu nổi): trên thanh lọc dính z-30, nên menu người dùng mở ra vẫn nằm trên mọi sticky; ngăn kéo z-50 và hộp thoại z-60 vẫn ở trên thanh trên.
- **AC-LAY-05.2 (Edge):** Given chiều cao thanh trên; When đổi; Then chỉ sửa MỘT nơi, biến CSS `--topbar-h` (52px) ở `index.css`; thanh trên, phần tử dính cấp trang (`top`) và `scroll-padding-top` của `html` đều đọc biến này, nên neo và cuộn tới phần tử (`scrollIntoView`) không bị thanh trên che.
- **AC-LAY-05.3 (Edge):** Given phần tử dính cấp trang (thanh lọc dính của Kế hoạch giao từ md); When thanh trên dính; Then `top` bằng `--topbar-h`: thanh lọc nằm ngay dưới thanh trên (không đè, không hở). Đầu bảng/lưới dính nằm trong khung cuộn riêng nên giữ `top-0` của khung đó. Thanh bên đứng yên (`AC-LAY-01.x`) không đổi. Không đổi API, SQL, quyền, nội dung menu.
- **AC-LAY-06.1 (Happy):** Given màn từ 768px có thanh bên; When xem chân thanh bên; Then có **một cụm VI/EN + sáng/tối** nằm trong dải riêng cuối thanh bên (`border-t`, không cuộn theo danh sách mục): ở trạng thái đầy đủ (256px) hai nhóm nút nằm ngang (đo 10/11/2026: VI/EN 60,2px + theme 77,8px, vừa); ở dải biểu tượng (80px, lòng 64px sau đệm) hai nhóm **xếp dọc** (đo: VI/EN 32,8×57,6px, theme 28,8×85,6px; xếp ngang cần ≥ 144px nên không vừa); khi ẩn thì `inert` cùng thanh bên; thanh trên **không còn** cụm này ở mọi độ rộng. Dưới 768px cụm nằm ở chân ngăn kéo (nằm ngang, vừa 288px), mọi nút có vùng chạm ≥ 40px (đo 40×40px) và Header 375px vẫn đúng 1 hàng 52px, không cuộn ngang trang. Mọi nút giữ `aria-label` theo ngôn ngữ và `aria-pressed`; không đổi khóa `localStorage` (`AC-ALL-04.7`), mục menu, quyền, route, API. **Đổi hành vi theo yêu cầu chủ dự án 10/11/2026** (như bản FE); thay vị trí cụm ở `AC-LAY-02.4`, `AC-ALL-04.2`, `AC-ALL-05.6`.
Nguồn: yêu cầu chủ dự án 08/11/2026 (AC-LAY-01/02), 09/11/2026 (AC-LAY-03), 09/11/2026 (AC-LAY-05), 10/11/2026 (AC-LAY-06 và đổi vị trí cụm ở `AC-LAY-02.4`, `AC-ALL-04.2`, `AC-ALL-05.6`, `AC-ALL-07.6`); `AC-ALL-07.17`; `AC-ALL-07.3`, `.4` (thay), `.5`, `.7`, `.8`; `AC-ALL-04.7` (bổ sung); `AC-POS-01.12`.

#### US-ALL-08: Server phục vụ giao diện (hạ tầng triển khai) · `ĐÃ CÓ` (nhánh `feat/b23-phuc-vu-giao-dien`, 04/11/2026, chờ duyệt PR) (`docs/operations/deploy.md` quyết định D1 = A)
**As a** người vận hành hệ thống, **I want to** chạy giao diện và API trên cùng một cổng của server NestJS (biến `WEB_DIST_DIR` trỏ tới `client/dist`), **So that** triển khai chỉ một container, một origin (cookie `pt_refresh` hoạt động, không cần nginx hay CORS), còn máy dev và test không đổi gì.
Việc hạ tầng, **không có BR, không mã quyền, không SP, schema, API mới**; không đụng `domain/`. Đây không phải chức năng nghiệp vụ nên không nằm trong F01 → F08 và không vi phạm mục 2.3 (non-goals).
- **AC-ALL-08.1 (Happy):** Given `WEB_DIST_DIR` trỏ tới thư mục có `index.html`; When `GET /`; Then 200, `Content-Type` HTML, nội dung có `<div id="root"`, `Cache-Control: no-cache`.
- **AC-ALL-08.2 (Happy):** Given như trên; When `GET`/`HEAD` một đường dẫn của giao diện không có đuôi file (`/position`, `/users`, `/position/12/34`); Then trả `index.html` (để React Router xử lý khi F5 hoặc mở thẳng liên kết).
- **AC-ALL-08.3 (Happy):** Given như trên; When gọi `/api/v1/*` và `/api/docs`; Then giữ nguyên như khi không có giao diện: `/api/v1/health` JSON, `/api/docs` 401 khi chưa có Basic Auth (AC-DOC-01.1; không bị trả `index.html`), `/api/v1/khong-co` 404 theo gói lỗi `{ success: false, error }`; `/api` và `/api/...` ngoài `/api/v1` không bao giờ trả `index.html`.
- **AC-ALL-08.4 (Happy):** Given file thật trong thư mục giao diện; When tải; Then đúng `Content-Type` (`font/woff2`, `image/png`, JavaScript); `Cache-Control`: `assets/*` (tên băm) `public, max-age=31536000, immutable`; `index.html` và `theme-init.js` `no-cache`; `fonts/*` và `brand/*` `public, max-age=86400`; file khác `no-cache`.
- **AC-ALL-08.5 (Edge):** Given không đặt `WEB_DIST_DIR`, hoặc trỏ tới thư mục không tồn tại hoặc thiếu `index.html`; When khởi động và `GET /`; Then server vẫn khởi động bình thường (trường hợp sai chỉ ghi cảnh báo), `/` là 404 mặc định của Express như trước và `/api/v1/health` vẫn 200: dev và test không bị ảnh hưởng.
- **AC-ALL-08.6 (Edge):** Given đường dẫn có đuôi file nhưng không có file (`/assets/cu-0000.js`, `/favicon.ico`); When `GET`; Then 404, **không** trả `index.html` (tránh trả HTML cho thẻ `<script>`, `<img>`).
- **AC-ALL-08.7 (Security):** Given thư mục giao diện nằm cạnh file ngoài nó; When yêu cầu đường dẫn thoát thư mục (`/../x`, `/%2e%2e/x`, `/fonts/..%2f..%2fx`) hoặc file ẩn (`/.hidden`); Then không đọc được nội dung (không 200 với nội dung file); các security headers của `helmet()` (`nosniff`, CSP, không `x-powered-by`) phủ cả trang và file tĩnh.
- **AC-ALL-08.8 (Security):** Given giao diện đang được phục vụ; When `POST`/`PUT`/`DELETE` tới đường dẫn giao diện (`/position`, `/users`); Then 404, không trả `index.html` (chỉ `GET`/`HEAD`).
- **AC-ALL-08.9 (Edge):** Given `WEB_DIST_DIR` đã đặt nhưng thư mục hoặc `index.html` thiếu; When khởi động với `NODE_ENV=production`; Then server **từ chối khởi động** (lỗi nêu đường dẫn đã resolve, không in giá trị nhạy cảm, thoát khác 0) để không có bản triển khai chạy mà thiếu giao diện; ngoài production vẫn chỉ cảnh báo và chạy chế độ chỉ-API (`AC-ALL-08.5`); production + đúng thì phục vụ bình thường; production + không đặt biến thì không đổi.
Nguồn: `docs/operations/deploy.md` mục 3 (D1), 5; `docs/plans/PROMPT-ANTIGRAVITY-DEPLOY.md` Việc 1; `.agent/rules.md` (Bảo mật); đặc tả E.0 (khởi tạo ứng dụng ở `app.setup.ts`, không đưa logic vào Controller/Service).

#### US-POS-01: Xem bảng vị thế và chi tiết cặp (F04, lõi) · `ĐÃ CÓ` (bước 6, 26/10/2026; dự phóng 28 ngày ở chi tiết: bước 13, 27/10/2026)
**As a** người dùng có quyền xem vị thế (PLANNER, FACTORY, VIEWER, ADMIN), **I want to** xem mức cảnh báo, số ngày tồn (DOI) và chi tiết từng cặp (nhà máy, nguyên liệu), **So that** tôi biết cặp nào sắp thiếu hoặc tồn dư để hành động.
- **AC-POS-01.1 (Happy):** Given đã nạp bộ ngày chốt; When mở bảng vị thế; Then mặc định ngày chốt mới nhất, một dòng cho mỗi cặp đang theo dõi trong phạm vi (dữ liệu mẫu 72 dòng), có mức theo BR-10 và số khớp đáp án tính tay.
- **AC-POS-01.2 (Happy):** Given bảng vị thế; When lọc theo nhà máy, Category, Nhóm, mức, tìm, sắp xếp, đổi 50/20/10/Tất cả; Then kết quả đúng bộ lọc.
- **AC-POS-01.3 (Happy):** Given một dòng; When mở chi tiết; Then thấy từng thành phần tính, ngưỡng đang áp dụng, dòng PO (tuổi, tô đỏ dòng trễ), TO đi đường, lệnh khóa, phiếu nhận sau ngày chốt.
- **AC-POS-01.4 (Security):** Given người dùng `ASSIGNED`; When gọi vị thế; Then chỉ nhận dòng nhà máy được gán; gọi nhà máy khác → 403.
- **AC-POS-01.5 (Empty):** Given chưa có lần nạp nào; When mở trang; Then trạng thái trống có hướng dẫn nạp file (với người có `import.run`).
- **AC-POS-01.6 (Happy):** Given bảng Vị thế (và bảng Gợi ý của Đề nghị mua); When bấm nút "Cột"; Then thấy danh sách mọi cột, bỏ chọn để ẩn, kéo tay nắm hoặc bấm ↑ ↓ để đổi thứ tự, có bộ cột "Đầy đủ"/"Gọn" và "Đặt lại mặc định"; bảng luôn hiện đủ cột theo mặc định (không tự ẩn theo độ rộng màn hình), hẹp thì cuộn ngang trong khung và hai cột Nhà máy, Mã NL dính bên trái; cột cố định và cột then chốt (Mức) không ẩn được, luôn còn ít nhất một cột; lựa chọn nhớ theo người dùng và bảng ở `localStorage` (hỏng, trống, cột lạ → mặc định hoặc bỏ qua), không lưu lên server; sắp xếp, lọc, tìm, phân trang (Tất cả/50/20/10) chạy y nguyên; VI/EN, sáng/tối, 375px dùng được. Nguồn: chủ dự án yêu cầu 06/11/2026; Q-064.
- **AC-POS-01.7 (Happy):** Given bảng Vị thế và bảng Gợi ý; When xem cột Mã NL; Then ô gồm mã (link ở Vị thế) và ngay dưới là tên nguyên liệu chữ nhỏ màu phụ, (cập nhật AC-POS-01.11: 1 dòng tên, cắt bằng …) có `title` đủ tên; không còn cột "Tên nguyên liệu" riêng; tiêu đề cột có hai nút sắp xếp "Mã NL" và "/ Tên"; lựa chọn cột đã lưu có mã `materialName` được bỏ qua, không lỗi. Nguồn: chủ dự án yêu cầu 08/11/2026.
- **AC-POS-01.8 (Happy):** Given dòng có nhiều cờ dữ liệu; When xem cột Cờ dữ liệu; Then chip xếp tối đa 2 dòng, nhãn không ngắt chữ, phần thừa gom thành chip "+N" có `title` liệt kê các cờ bị gom; dòng bảng không cao thêm vì cờ. Nguồn: 08/11/2026.
- **AC-POS-01.9 (Happy):** Given cột "Khóa (kg)" của bảng Vị thế (nằm ngay sau SOH, trước Khả dụng) và mục "Lệnh khóa" ở chi tiết cặp; When giá trị > 0; Then chữ đậm màu cảnh báo (`text-danger`, đạt tương phản AA ở chủ đề sáng và tối), giá trị 0 giữ màu thường. Nguồn: 08/11/2026.
- **AC-POS-01.10 (Happy):** Given bảng Vị thế và bảng Gợi ý; When xem ô Mã NL; Then dòng đầu là chip nhỏ mã nhà máy (có `title`) đứng ngay trước mã NL, dòng dưới là tên NL; không còn cột "Nhà máy" riêng (bề rộng ô cố định 248 px); tiêu đề ô có ba nút sắp xếp "Mã NL", "/ Tên", "/ Nhà máy"; lựa chọn cột đã lưu có mã `factoryCode` được bỏ qua, không lỗi; bộ lọc Nhà máy phía trên giữ nguyên. Nguồn: chủ dự án yêu cầu 08/11/2026.
- **AC-POS-01.11 (Happy):** Given bảng Vị thế; When xem một dòng cặp nhà máy–nguyên liệu; Then dòng cao tối đa 2 dòng chữ (≈ ≤ 56 px): ô Mã NL = chip nhà máy + mã / tên 1 dòng; ô Cờ tối đa 2 dòng chip (đệm dọc nhỏ), phần thừa "+N"; cột "Khóa (kg)" riêng bỏ, gộp vào ô SOH (SOH ở trên, dòng dưới chữ nhỏ "Khóa x", đậm `text-danger` khi > 0, ẩn khi 0); tiêu đề ô SOH có hai nút sắp xếp "SOH" và "/ Khóa"; thứ tự cột: Mã NL → Mức → DOI → Ngày hết hàng → SOH/Khóa → Khả dụng → Tiêu hao → Đi đường → PO chưa giao → Cờ; lựa chọn cột đã lưu có mã `blockedKg` được bỏ qua. Nguồn: chủ dự án yêu cầu 08/11/2026.
- **AC-POS-01.12 (Happy):** Given màn hình rộng (ví dụ 1920 px) và thanh bên mở; When xem bất kỳ trang có bảng (Vị thế, Đề nghị mua, Kế hoạch giao, Dashboard…); Then vùng nội dung chính giãn hết bề ngang còn lại cạnh thanh bên (không còn khối căn giữa `max-w-6xl`), đệm hai bên `px-4`, từ `lg` là `px-6`; bảng chỉ cuộn ngang trong chính nó (`min-w-0`), trang không tràn; trang chữ/thẻ ngắn (Tài khoản, 403/404) giữ giới hạn đọc cục bộ ở chính trang. Nguồn: chủ dự án yêu cầu 08/11/2026.
- **AC-POS-01.13 (Happy):** Given bảng Vị thế; When mở trang; Then thanh tìm kiếm + bộ lọc (Ngày chốt, Nhà máy, Category, Nhóm, Mức, Cờ dữ liệu) + nút chọn cột nằm trong một thẻ `FilterCard` gọn, xếp một hàng wrap (ô tìm co giãn), từ màn hẹp xếp dọc; hành vi lọc, phân trang, query URL, quyền giữ nguyên; thành phần dùng chung (`DataTable` prop `toolbarCard`) chỉ Vị thế bật. Nguồn: mẫu khung đã duyệt, chủ dự án 08/11/2026.
- **AC-POS-01.14 (Happy):** Given bảng Vị thế có dữ liệu; When xem phía trên bảng; Then dải 5 thẻ Nguy cấp / Cảnh báo / Cân đối / Tồn dư / Không nhu cầu hiện số cặp do server đếm (`GET /dashboard/summary`, theo ngày chốt, nhà máy, Category, Nhóm; không theo Mức, Cờ, ô tìm) và thẻ "Tồn bị khóa" (tổng kg, không nhấp); bấm thẻ mức = đặt bộ lọc "Mức", bấm lại = bỏ lọc, thẻ đang chọn `aria-pressed="true"`; lỗi hoặc thiếu quyền `dashboard.view` thì số hiện "—" nhưng thẻ vẫn lọc được; 2 cột ở 375 px. Nguồn: mẫu khung đã duyệt, chủ dự án 08/11/2026.
- **AC-POS-01.15 (Happy):** Given bảng Vị thế ở màn hẹp (< 640 px); When mở trang; Then thanh lọc chỉ hiện ô Tìm kiếm và nút "Bộ lọc (n)" (n = số bộ lọc đang bật, không tính ngày chốt mặc định; `aria-expanded`, `aria-controls`), các ô lọc còn lại nằm trong khối đóng mặc định, bấm nút thì mở/đóng; thẻ mức hiện ngay dưới, đầu bảng hoặc dòng dữ liệu đầu tiên thấy được trong một màn hình ở 375×812; từ 640 px khối luôn mở và các ô lọc vừa một hàng ở 1280 px (thanh bên mở); nhãn thẻ "Tồn bị khóa" không bị cắt. Nguồn: điều phối 08/11/2026 sau đo thật PR #85.
- **AC-POS-01.16 (Happy):** Given bảng Vị thế và trang Đề nghị mua; When xem tiêu đề cột và chú giải; Then nhãn là "PO chưa giao (kg)" (EN "Undelivered PO (kg)"), không còn chuỗi "PO đang về" trong giao diện, i18n, mô tả API; cách tính không đổi (BR-19b, BR-25a), "Đi đường" vẫn là cột riêng từ TO (BR-20). Nguồn: chủ dự án chốt 08/11/2026.
- **AC-POS-01.17 (Happy):** Given bảng Vị thế; When mở bộ chọn cột; Then có thêm cột tham khảo: "Ngày được bảo vệ" (BR-16a), "Cần hàng về trước" (mốc tầng 1 hàng đã lên lịch, BR-34a), "Đặt muộn nhất" (mốc tầng 2 trừ lead time NCC, BR-34a; ô trống có chú thích lý do khi di chuột), "Tiêu hao tháng trước (kg)" (MTD cuối tháng trước, BR-06b), "Tiêu hao MTD (kg)" (BR-06), "Dự báo tháng (kg)" (BR-14); ngày hiện dd/MM/yyyy, rỗng hiện "—"; mặc định hiện Ngày được bảo vệ, Cần hàng về trước, Đặt muộn nhất (cùng PO chưa giao), mặc định ẩn ba cột tiêu hao/dự báo; bộ "Đầy đủ" bật tất cả, bộ "Gọn" ẩn cả nhóm cột phụ và ba cột ẩn mặc định; người dùng đã lưu cấu hình cột cũ không thấy cột mới tự hiện; sắp xếp được theo cả sáu cột (server sắp sau khi tính). Số lấy từ API, giao diện không tính lại (G3). "Ngưỡng %" và "Lịch giao 7N" chưa làm: chờ chủ dự án chốt công thức (Q-066, Q-067). Nguồn: chủ dự án yêu cầu 08/11/2026.
- **AC-POS-01.18 (Happy):** Given bảng Vị thế có Tiêu hao MTD và nhu cầu tháng; When bật cột "Ngưỡng %"; Then hiện Tiêu hao MTD ÷ nhu cầu tháng đang dùng × 100 (1 số lẻ, ví dụ 132,913 ÷ 177,596 = 74,8%), trống "—" khi không có MTD hoặc nhu cầu tháng ≤ 0; cột tắt mặc định, sắp xếp được, người dùng đã lưu cấu hình cũ không thấy nó tự hiện (BR-54). Nguồn: chủ dự án chốt 08/11/2026 (Q-066).
- **AC-POS-01.19 (Happy):** Given cặp có kế hoạch giao sau ngày chốt C; When bật cột "Lịch giao 7N (kg)"; Then hiện tổng kế hoạch giao có ngày trong (C, C+7], gồm cả dòng không PO, không gồm ngày C, ngày C+8 trở đi hay TO đi đường; không có kế hoạch → 0; cột tắt mặc định, sắp xếp được (BR-54). Nguồn: chủ dự án chốt 08/11/2026 (Q-067).
- **AC-POS-01.20 (Happy, đã duyệt 08/11/2026, Q-068):** Given cặp có dự báo; When mở chi tiết cặp; Then ghi "Dự báo theo file ngày … (mặc định)" hoặc "(đã chọn)" theo nguồn `forecastSource` (BR-55); cặp không có dự báo hiện "Thiếu dự báo" như hiện nay; nhãn có trong VI và EN.
Nguồn: đặc tả 5.4; BR-03 → BR-16a, BR-34 → BR-36a; AC-04.01 → AC-04.03.

#### US-POS-02: Cảnh báo dữ liệu cũ và cờ dữ liệu (BR-48 → BR-51, BR-19c) · `ĐÃ CÓ` (BR-48 ở bước 6; BR-19c, BR-49 → BR-51 ở bước 12, 27/10/2026)
**As a** người dùng xem vị thế hoặc Bảng điều khiển, **I want to** thấy thanh "dữ liệu cũ" và các cờ cảnh báo, **So that** tôi không quyết định theo số liệu đã quá hạn hoặc bỏ sót cặp bất thường.
- **AC-POS-02.1 (Happy, BR-48):** Given hôm nay (`APP_TIMEZONE`) − ngày chốt mới nhất > `StaleDataDays` (mặc định 2); When mở màn hình; Then hiện thanh "Dữ liệu cũ" kèm ngày chốt đang có; chỉ hiển thị, không đổi mức (BR-10).
- **AC-POS-02.2 (Edge):** Given chênh đúng bằng `StaleDataDays` hoặc chưa nạp lần nào hoặc ngày chốt ở tương lai; When mở màn hình; Then không hiện thanh (chưa nạp: màn hình có trạng thái trống riêng).
- **AC-POS-02.3 (Happy, BR-19c):** Given dòng PO Pending có tuổi tính theo `PoAgeReference`; When quá `PoLateMonths`; Then cặp gắn cờ "PO trễ hạn nhận" kèm tuổi (tháng, ngày).
- **AC-POS-02.4 (Happy, BR-49 → BR-51):** Given dữ liệu đủ điều kiện; When mở bảng vị thế; Then hiện cờ "Tồn không sử dụng", "Cần đặt hàng", "Tiêu hao lệch dự báo" (giá trị mặc định 60 ngày, 20 ngày, 30%: `CONFIRMED`, chủ dự án chốt 26/10/2026, Q-021 mục C).
Nguồn: BR-48 (`CONFIRMED`, Q-014); AC-48.01 → AC-48.05 của `docs/plans/TASK-B06-plan.md` đã đạt (PR #12).

#### US-POS-03: Xuất Excel bảng vị thế (F04) · `ĐÃ DUYỆT 14/11/2026` · `ĐÃ CÓ` (Q-078)
**As a** người có quyền xem vị thế (PLANNER, FACTORY, VIEWER, ADMIN), **I want to** tải bảng vị thế đang lọc ra file Excel, **So that** gửi báo cáo cho cấp trên hoặc làm việc tiếp ngoài hệ thống mà không phải chép tay.
- **AC-POS-03.1 (Happy):** Given đang xem vị thế ngày chốt C với bộ lọc, ô tìm và cách sắp xếp đã chọn; When bấm "Xuất Excel"; Then tải file `vi-the-<yyyyMMdd của C>.xlsx` gồm **mọi dòng khớp bộ lọc** (mọi trang, không chỉ trang đang xem), đúng thứ tự sắp xếp đang chọn, các cột đang hiện trong bộ chọn cột, tiêu đề cột theo ngôn ngữ đang chọn; hàng đầu ghi ngày chốt và thời điểm xuất (`dd/MM/yyyy HH:mm`, `APP_TIMEZONE`).
- **AC-POS-03.2 (Data):** Given cùng bộ lọc; When so file với màn hình; Then mọi con số giống hệt (cùng nguồn dữ liệu từ server, giao diện không tính lại — G3); số lượng là **ô số** (không phải chuỗi), ngày là **ô ngày**, mức cảnh báo và cờ ghi bằng chữ theo ngôn ngữ đang chọn.
- **AC-POS-03.3 (Security):** Given FACTORY được gán nhà máy BD; When xuất; Then file chỉ có cặp của BD (phạm vi lọc ở server như màn xem); người không có `position.view` không thấy nút, gọi API dữ liệu nhận 403.
- **AC-POS-03.4 (Edge):** Given bộ lọc không còn dòng nào; Then nút "Xuất Excel" tắt. Given ô chữ bắt đầu bằng `=`, `+`, `-` hoặc `@` (ví dụ tên nguyên liệu); Then ô được ghi dạng **chữ**, không thành công thức.
- **AC-POS-03.5 (Error):** Given lấy dữ liệu lỗi giữa chừng; Then báo lỗi theo ngôn ngữ đang chọn, không tải file dở.

#### US-DEL-01: Xuất Excel kế hoạch giao tuần (F07) · `ĐÃ DUYỆT 14/11/2026` (chưa code; Q-078; theo TASK-050 của bản FE)
**As a** người có quyền xem kế hoạch giao (PLANNER, FACTORY, VIEWER, ADMIN), **I want to** tải kế hoạch giao của tuần đang xem ra Excel, mỗi chuyến một dòng, **So that** đối chiếu với nhà cung cấp, kho nhận và lưu hồ sơ.
- **AC-DEL-01.1 (Happy):** Given tuần W (Thứ 2) với bộ lọc nhà máy, nguyên liệu, NCC đang chọn; When bấm "Xuất Excel"; Then tải file `ke-hoach-giao-<yyyyMMdd của Thứ 2>.xlsx`, mỗi (dòng kế hoạch, ngày có lượng kế hoạch > 0) là **một dòng** gồm: nhà máy, mã NL, tên NL, mã NCC, tên NCC, PO hoặc "Không PO", ngày (ô ngày), thứ, tấn kế hoạch, tấn đã nhận, trạng thái, ghi chú; xếp theo ngày, nhà máy, nguyên liệu, NCC.
- **AC-DEL-01.2 (Data):** Given lưới có dòng nháp "Đề xuất" hoặc ô sửa chưa lưu; When xuất; Then file theo **đúng những gì đang thấy trên lưới**, ô chưa lưu có trạng thái "Nháp"; số đã nhận lấy từ server (BR-26b), giao diện không tính lại.
- **AC-DEL-01.3 (Security):** Given FACTORY được gán BD; When xuất; Then chỉ có dòng của BD (dữ liệu tuần đã lọc phạm vi ở server); người không có `delivery-plan.view` không vào được màn hình (như hiện tại).
- **AC-DEL-01.4 (Edge):** Given tuần không có chuyến nào; Then nút tắt. Ô chữ bắt đầu bằng `=`, `+`, `-`, `@` ghi dạng chữ.

#### US-DEL-02: Chụp lịch giao dạng ảnh gửi nhà cung cấp (F07) · `ĐÃ DUYỆT 14/11/2026` (chưa code; Q-078; theo TASK-050 "Chụp lịch" của bản FE)
**As a** PLANNER hoặc FACTORY, **I want to** tạo ảnh lịch giao tuần **riêng cho từng nhà cung cấp**, **So that** gửi NCC qua Zalo hoặc email để họ chuẩn bị hàng, không lộ thông tin của NCC khác hay số liệu nội bộ.
- **AC-DEL-02.1 (Happy):** Given tuần W; When mở "Chụp lịch", chọn một NCC (tùy chọn thêm một nhà máy); Then trình duyệt dựng **ảnh PNG nền trắng** (không theo chế độ sáng/tối) gồm: tiêu đề, tuần (`dd/MM – dd/MM/yyyy`), tên NCC, 7 cột Thứ 2 → Chủ nhật (Chủ nhật ghi "Không giao"), mỗi chuyến có nhà máy nhận, mã + tên nguyên liệu, số tấn, PO hoặc "Không PO"; mỗi cột có tổng tấn; chân ảnh ghi thời điểm chụp; chữ theo ngôn ngữ đang chọn, tiếng Việt hiện đủ dấu.
- **AC-DEL-02.2 (Data):** Given lưới đang có nháp hoặc sửa chưa lưu; When chụp; Then ảnh **chỉ gồm chuyến đã lưu** của tuần W (kể cả khi trang đang lọc hẹp hơn), hộp thoại báo "Có thay đổi chưa lưu, ảnh không gồm các thay đổi này".
- **AC-DEL-02.3 (Security, riêng tư):** Given ảnh cho NCC X; Then ảnh **không có** dòng của NCC khác, tồn kho, mức cảnh báo, số đã nhận/còn thiếu, ghi chú của dòng kế hoạch; chỉ có thêm ghi chú người chụp gõ trong hộp thoại (tùy chọn, tối đa 200 ký tự).
- **AC-DEL-02.4 (Happy):** Given tuần có chuyến của nhiều NCC; When bấm "Tải tất cả NCC"; Then tải **một file ZIP**, mỗi NCC có chuyến đã lưu một ảnh tên `lich-giao-<mã NCC>-<yyyyMMdd>.png`.
- **AC-DEL-02.5 (Happy/Error):** When bấm "Sao chép ảnh"; Then ảnh vào clipboard; trình duyệt chặn → báo cách khác (tải ảnh), không lỗi trang.
- **AC-DEL-02.6 (Security):** Given FACTORY được gán BD; Then danh sách NCC và ảnh chỉ gồm chuyến của BD. Ứng dụng **không gửi email, không lưu ảnh ở server, không ghi trạng thái "Đã gửi"** (không thêm khóa `localStorage`, giữ `AC-ALL-07.4`); không thêm API, SP hay bảng.
- **AC-DEL-02.7 (Edge):** Given NCC không có chuyến đã lưu trong tuần W; Then không có trong danh sách chọn; tuần không có chuyến nào → nút "Chụp lịch" tắt. Tên dài xuống dòng trong thẻ, không tràn khỏi ảnh; ảnh chỉ vẽ sau khi phông chữ đã tải xong.

Nguồn: yêu cầu chủ dự án 14/11/2026 (xuất Excel cho Vị thế và Kế hoạch giao; lịch giao dạng ảnh gửi NCC). Mẫu: bản FE `src/features/delivery-plan/planExport.ts`, `snapshotCanvas.ts`, `zipStore.ts` (TASK-050, chủ dự án duyệt 20/10/2026); khác bản FE: bỏ trạng thái "Đã gửi" lưu `localStorage`. Không thêm BR. Quyền: Q-078.

### PHÂN HỆ 1: QUẢN TRỊ HỆ THỐNG (`ADMIN`)

#### US-ADM-01: Quản lý tài khoản và gán nhà máy (F01b) · `ĐÃ CÓ`
**As a** quản trị viên, **I want to** tạo tài khoản, chỉ định vai trò và gán nhà máy phụ trách, **So that** nhân viên có định danh và chỉ thao tác đúng địa bàn được giao.
- **AC-ADM-01.1 (Happy):** Given ADMIN ở màn hình Tài khoản; When nhập thông tin hợp lệ, chọn vai trò `FACTORY`, gán nhà máy Bình Dương, đặt **mật khẩu tạm** (≥ 8 ký tự) và bấm "Lưu"; Then tài khoản được tạo (201) và màn hình báo thành công. Hệ thống **không gửi email** (Q8); ADMIN tự chuyển mật khẩu tạm cho người dùng.
- **AC-ADM-01.2 (Error):** Given vai trò phạm vi `ASSIGNED`; When không chọn nhà máy mà bấm "Lưu"; Then 400, không tạo dòng.
- **AC-ADM-01.3 (Security, A7):** Given người không phải ADMIN; When gửi yêu cầu gán vai trò `ADMIN`; Then 403.
- **AC-ADM-01.4 (Happy):** Given danh sách tài khoản; When lọc, tìm, sắp xếp, phân trang; Then đúng kết quả, không trả mật khẩu hoặc hash.
Nguồn: đặc tả 5.1, 3.4; AC-01.05; AC-T39.07, AC-T39.08.

#### US-ADM-02: Khóa tài khoản và thu hồi quyền tức thời (F01b) · `ĐÃ CÓ`
**As a** quản trị viên, **I want to** khóa tài khoản nhân viên nghỉ việc hoặc có rủi ro, **So that** họ bị ngắt truy cập ngay.
- **AC-ADM-02.1 (Happy):** Given tài khoản đang hoạt động; When ADMIN chuyển sang khóa và xác nhận; Then request tiếp theo của tài khoản đó bị từ chối (401), không cần đợi hết phiên (A6).
- **AC-ADM-02.2 (Safety):** Given ADMIN đăng nhập; When tự khóa, tự hạ quyền hoặc tự đổi vai trò mình; Then 403 (đặc tả 3.4), nhờ đó luôn còn ít nhất một ADMIN.
- **AC-ADM-02.3 (Safety):** Given tài khoản đã có dữ liệu; When xóa; Then 409 nêu loại dữ liệu và số dòng, gợi ý khóa (D3).
Nguồn: đặc tả 3.3 (A6, D3), 3.4.

#### US-ADM-03: Xem nhật ký thao tác (F01c) · `ĐÃ CÓ` (bước 14, 27/10/2026), mã quyền mới `audit.view`
**As a** quản trị viên, **I want to** tra cứu nhật ký thao tác sửa số liệu, khóa hàng, nạp file, đổi quyền, **So that** tôi truy vết trách nhiệm khi có tranh chấp.
- **AC-ADM-03.1 (Happy):** Given đã có thao tác thay đổi dữ liệu; When ADMIN mở "Nhật ký" và lọc theo ngày, người, hành động; Then thấy thời điểm, tài khoản, IP, hành động, đối tượng, kết quả, chi tiết.
- **AC-ADM-03.2 (Happy, Q7 `PROPOSED`):** Given các hành động **sửa tay nhu cầu, khóa/mở khóa hàng, lưu kế hoạch giao, đổi quyền**; When xem chi tiết; Then thấy giá trị cũ và mới trong `Detail` dạng JSON (≤ 1000 ký tự). Với lưu kế hoạch giao ghi **tóm tắt** (số ô đổi, tổng cũ → mới theo kg) vì giới hạn độ dài. Không đổi schema.
- **AC-ADM-03.3 (Security):** Given màn hình nhật ký; When có thao tác nhằm sửa hoặc xóa dòng nhật ký; Then không có nút giao diện và mọi API như vậy bị chặn (bảng chỉ thêm dòng, G2a).
- **AC-ADM-03.4 (Security):** Given người không có `audit.view`; When gọi API nhật ký; Then 403.
Nguồn: bảng `sys_Audit_Log`; đặc tả E.3 bước 14; G2a.

#### US-ADM-04: Phân quyền động: vai trò và ma trận quyền (F01c) · `ĐÃ CÓ` (bước 14, 27/10/2026)
**As a** quản trị viên, **I want to** tạo vai trò mới và tick quyền, **So that** tôi cấp quyền đúng việc mà không đổi code.
- **AC-ADM-04.1 (Happy):** Given ADMIN ở "Phân quyền"; When tạo vai trò, đặt mã, tên, phạm vi và tick quyền rồi Lưu; Then vai trò và quyền ghi trong một transaction và gán được ở màn hình Tài khoản.
- **AC-ADM-04.2 (Happy):** Given một người dùng thuộc vai trò đó; When ADMIN bỏ một quyền; Then request kế tiếp của người đó bị 403 (A6).
- **AC-ADM-04.3 (Error):** Given mã vai trò sai mẫu, trùng mã hoặc tên, hoặc mã quyền lạ; When Lưu; Then 400 hoặc 409, không ghi gì.
- **AC-ADM-04.4 (Security):** Given vai trò hệ thống ADMIN; When sửa quyền, phạm vi hoặc xóa; Then 403.
- **AC-ADM-04.5 (Error):** Given vai trò còn người dùng; When xóa; Then 409 kèm số người.
- **AC-ADM-04.6 (Happy):** Given vai trò ADMIN (chủ dự án quyết 08/11/2026, BR-58); When xem Phân quyền hoặc `GET /roles`, hoặc người ADMIN gọi API bất kỳ; Then ADMIN có đủ mọi mã trong danh mục (kể cả `import.run`, mã thêm sau), hiển thị đã chọn và khóa; vai trò khác vẫn sửa được.
- **AC-ADM-04.7 (Security):** Given dòng `sys_Role_Permission` của ADMIN thiếu hoặc thừa mã lạ; When tính quyền; Then vẫn đủ mọi mã trong danh mục, mã lạ bị bỏ; mã quyền không có trong danh mục luôn bị từ chối (G5).
- **AC-ADM-04.8 (Security, BR-59):** Given người có `role.manage` nhưng không phải ADMIN (vd PLANNER được thêm `role.manage`, có 20 quyền); When tạo hoặc sửa vai trò (kể cả vai trò của chính mình) với mã quyền ngoài tập quyền của mình; Then 403 `FORBIDDEN`, `details` nêu các mã vượt, nhật ký FAILURE, vai trò không đổi. Chỉ chọn trong quyền của mình thì được; ADMIN (đủ mọi mã) không bị chặn.
- **AC-ADM-04.9 (Security, BR-59):** Given người có `user.update` (hoặc `user.create`) nhưng không phải ADMIN; When tạo tài khoản với vai trò, hoặc đổi vai trò của tài khoản sang vai trò, có quyền ngoài tập quyền của mình; Then 403, nhật ký FAILURE, tài khoản không đổi. Vai trò có tập quyền nằm trong quyền của mình thì gán được; sửa họ tên, khóa người giữ nguyên vai trò không bị kiểm; A7 (AC-ADM-01.3) vẫn áp dụng.
Nguồn: đặc tả 3.3 (A1 → A4); AC-T39.02 → AC-T39.06, AC-T40.xx.

#### US-ADM-05: Sửa cấu hình chung và thuộc tính danh mục (F02b) · `ĐÃ CÓ` (bước 9, 26/10/2026)
**As a** quản trị viên, **I want to** sửa tham số chung (`cfg_System`) và thuộc tính danh mục, **So that** ngưỡng và quy tắc theo đúng thực tế mà không đổi code.
- **AC-ADM-05.1 (Happy):** Given ADMIN có `system-config.edit`; When lưu cấu hình hợp lệ (Critical < Warning < Overstock ≤ OverstockLowUsage); Then lưu, ghi người sửa và thời điểm; mức của cặp đổi theo.
- **AC-ADM-05.2 (Error):** Given Warning ≤ Critical; When lưu; Then 400, không đổi.
- **AC-ADM-05.3 (Error, BR-12b):** Given sửa làm ngưỡng ghi đè của một cặp sai thứ tự; When lưu; Then không lưu, nêu danh sách cặp cần sửa.
- **AC-ADM-05.4 (Happy):** Given `StaleDataDays`, `TransitAlertDays` và các tham số khác; When ADMIN đổi giá trị; Then các màn hình dùng ngay (BR-48, BR-44).
- **AC-ADM-05.5 (Happy):** Given ADMIN có `material.edit`, `supplier.edit`; When sửa PIC, số lẻ hiển thị, lead time NCC; Then lưu và nạp lại Master không ghi đè (BR-31).
Nguồn: đặc tả 5.2, 8.5; AC-02.02, AC-02.03, AC-02.05.

#### US-DOC-01: Xem tài liệu API có mật khẩu (Swagger) · `ĐÃ CÓ` (05/11/2026)
**As a** quản trị viên, **I want to** mở tài liệu API từ menu và phải đăng nhập mới xem được, **So that** mô tả API không lộ ra internet khi app deploy công khai.
- **AC-DOC-01.1 (Security):** Given chưa gửi `Authorization`; When mở `/api/docs`, tài nguyên dưới nó hoặc `/api/docs-json` (kể cả viết hoa/thường khác); Then 401 kèm `WWW-Authenticate: Basic realm="PremixTrack API"` để trình duyệt hỏi mật khẩu.
- **AC-DOC-01.2 (Security):** Given header Basic hỏng hoặc thiếu mật khẩu; When mở trang; Then 401, không truy vấn CSDL.
- **AC-DOC-01.3 (Security):** Given sai mật khẩu hoặc tên không tồn tại; When mở trang; Then 401 cùng một thông báo (không nói sai phần nào), vẫn so bcrypt để thời gian không lộ tên có tồn tại; phản hồi không chứa mật khẩu.
- **AC-DOC-01.4 (Security):** Given đúng tài khoản nhưng vai trò không có `api-docs.view`; When mở trang; Then 403.
- **AC-DOC-01.5 (Happy):** Given tài khoản có `api-docs.view`; When mở trang; Then 200 cho trang, tài nguyên Swagger UI và spec; quyền đọc lại từ CSDL mỗi request (A6); nút Authorize (Bearer) giữ nguyên và mỗi API vẫn kiểm quyền riêng.
- **AC-DOC-01.6 (Security):** Given tài khoản bị khóa; When mở trang với mật khẩu đúng; Then 401 chung như sai mật khẩu (không lộ trạng thái khóa).
- **AC-DOC-01.7 (Security):** Given sai quá 5 lần / 15 phút / IP; When thử tiếp, kể cả mật khẩu đúng; Then 429 kèm `Retry-After`; khóa riêng (`docs:<ip>`), không chặn đăng nhập giao diện.
- **AC-DOC-01.8 (Happy):** Given cổng tài liệu; When gọi `/api/v1/*`; Then không bị ảnh hưởng (vẫn Guard Bearer, không có `WWW-Authenticate: Basic`).
- **AC-DOC-01.9 (Security):** Given `NODE_ENV` khác `production` (máy dev); When mở trang; Then vẫn bắt buộc mật khẩu, không có cửa sau.
- **AC-DOC-02.1 (Happy):** Given người dùng có `api-docs.view`; When mở menu người dùng ở thanh trên (thay vì nhóm Quản trị của thanh bên, từ `AC-LAY-02.6`); Then thấy dòng "Tài liệu API" (EN: "API docs") giữa Đổi mật khẩu và Đăng xuất, mở `/api/docs` ở tab mới (`target="_blank"`, `rel="noopener noreferrer"`); người không có quyền không thấy; dòng có biểu tượng, tên và gợi ý "mở ở tab mới" (aria-label/title).
Nguồn: Q-005 (đổi quyết định 05/11/2026); skill.md mục 5 (least privilege, deny by default, brute force).

### PHÂN HỆ 2: ĐIỀU PHỐI TRƯỞNG CHUỖI CUNG ỨNG (`PLANNER`, SUP Execution)

#### US-SUP-01: Nạp Master Data (F03a) · `ĐÃ CÓ`
**As a** PLANNER, **I want to** nạp file Master Data khi có nguyên liệu, nhà cung cấp, cặp mới, **So that** toàn hệ thống dùng một danh mục chuẩn.
- **AC-SUP-01.1 (Happy):** Given file Master hợp lệ; When tải lên, xem trước rồi "Ghi dữ liệu"; Then mã mới được thêm, mã đã có cập nhật theo mã, thuộc tính riêng (ngưỡng, PIC, lead time, theo dõi) giữ nguyên (BR-31).
- **AC-SUP-01.2 (Error):** Given file thiếu sheet hoặc cột bắt buộc (ví dụ `Item code`, `Bao (kg)`, `Org code`); When xem trước hoặc nạp; Then báo đúng tên sheet, cột thiếu, **không ghi** gì.
- **AC-SUP-01.3 (Edge):** Given nạp lại cùng file; When ghi; Then không thêm dòng mới (idempotent).
Nguồn: đặc tả 5.3, 8.4; AC-03.01, AC-03.04.

#### US-SUP-02: Bật/tắt theo dõi cặp (nhà máy, nguyên liệu) (F02) · `ĐÃ CÓ` (bước 9, 26/10/2026; `factory-material.edit` sang PLANNER ở bước 5a)
**As a** PLANNER, **I want to** bật hoặc tắt cờ theo dõi của một cặp, **So that** hệ thống chỉ tính và cảnh báo nguyên liệu đang chạy sản xuất.
- **AC-SUP-02.1 (Happy):** Given cặp ngừng sản xuất; When PLANNER tắt theo dõi và Lưu; Then cặp ẩn khỏi vị thế và đề xuất giao, lịch sử dữ liệu vẫn giữ.
- **AC-SUP-02.2 (Warning, BR-52 `PROPOSED`):** Given cặp còn PO Pending > 0 (tổng còn lại ở ngày chốt mới nhất); When PLANNER tắt theo dõi; Then hệ thống báo "Cặp này vẫn còn đơn mua hàng đang chờ nhận, bạn có chắc chắn?" và chỉ lưu khi gửi xác nhận (thiếu xác nhận → 409, không ghi, cùng kiểu `confirmBackfill` của BR-38).
- **AC-SUP-02.3 (Security):** Given FACTORY hoặc VIEWER; When gọi API đổi theo dõi; Then 403.
Nguồn: đặc tả 5.2; BR-31, BR-52 (mới).

#### US-SUP-03: Nạp Forecast (F03b) · `ĐÃ CÓ`
**As a** PLANNER, **I want to** nạp file RM Usage mới nhất, **So that** mọi nhà máy tính DOI trên cùng một phiên bản dự báo.
- **AC-SUP-03.1 (Happy):** Given file Forecast hợp lệ; When tải lên và nạp; Then lưu một version (mặc định tháng chứa ngày lập, đổi được), nạp lại cùng version thì thay (BR-15b); vị thế dùng dự báo mới.
- **AC-SUP-03.2 (Error):** Given file có nhà máy hoặc nguyên liệu không có trong Master; When xem trước; Then lỗi dòng nêu rõ dòng vi phạm, từ chối ghi.
- **AC-SUP-03.3 (Edge, đã duyệt 08/11/2026, Q-068/Q-069/Q-075):** Given file Forecast chỉ có một nhà máy (ví dụ Bình Dương) với ngày lập bất kỳ; When ghi; Then chỉ thay dòng của nhà máy đó trong (tháng, ngày lập) ấy, **không xóa nhà máy khác**; từ khi ngày lập ≤ ngày chốt, nhà máy đó dùng file này, NL vắng trong file = không có dự báo, nhà máy khác giữ bản của họ (BR-56).
- **AC-SUP-03.4 (Happy, đã duyệt 08/11/2026, Q-077):** Given file Forecast hợp lệ chỉ có một (hoặc vài) nhà máy; When xem trước; Then bản xem trước nêu nhà máy có trong file và số dòng hiện có của từng nhà máy ở version (tháng, ngày lập) của file, giao diện hiện "File này có nhà máy BD; sẽ thay N dòng của BD trong version ngày D, không đụng nhà máy khác" (VI/EN); file còn lỗi hoặc thiếu ngày lập thì không hiện (không bịa số); không ghi gì.
Nguồn: đặc tả 5.3, 8.4; BR-14, BR-15b.

#### US-SUP-04: Nạp bộ 5 file ngày chốt (F03b) · `ĐÃ CÓ`
**As a** PLANNER, **I want to** nạp bộ 5 file ERP của một ngày chốt, **So that** hệ thống có số tồn thực tế, giao dịch, PO và TO của ngày đó.
- **AC-SUP-04.1 (Happy):** Given đủ 5 file (On Hand, Movement, PO Pending, PO receipt, Transfer Order); When bấm "Ghi dữ liệu"; Then ghi trong **một transaction** (lỗi giữa chừng → hoàn tác toàn bộ), lưu file gốc, kiểm chéo ghi cảnh báo. Số tồn khả dụng, DOI, mức **được tính khi xem** từ dữ liệu đã nạp (không lưu số tính sẵn, DEC-04).
- **AC-SUP-04.2 (Error):** Given chỉ 4 file; When xem trước hoặc nạp; Then từ chối và nêu file thiếu (BR-17).
- **AC-SUP-04.3 (Warning):** Given file có ngày chốt cũ hơn ngày chốt mới nhất của cùng loại; When xem trước; Then báo "nạp bù" kèm hai ngày; ghi phải gửi `confirmBackfill = true`, thiếu → 409 (BR-38).
- **AC-SUP-04.4 (Edge):** Given nạp lại cùng ngày chốt; When ghi; Then thay dữ liệu, không nhân đôi.
Nguồn: đặc tả 5.3, 6.3; BR-15e, BR-17, BR-22, BR-38; AC-03.02, AC-03.03.

#### US-SUP-05: Đề xuất lịch giao hàng (F07, F04c) · `ĐÃ CÓ` (bước 13, 27/10/2026; Q-025: làm theo domain, "PO bổ sung sau" và BR-36d để sau)
**As a** PLANNER, **I want to** bấm "Đề xuất" để hệ thống điền nháp lịch giao theo tồn và tiêu hao, **So that** tôi nhanh phân bổ PO mở về các nhà máy sắp hết hàng.
- **AC-SUP-05.1 (Happy):** Given có PO còn lại và cặp sắp thiếu; When bấm "Đề xuất" trên lưới tuần; Then điền **dòng hoặc ô nháp** cho mọi cặp trong bộ lọc và phạm vi, tránh Chủ nhật, dòng đã lưu giữ nguyên; chưa lưu thì chưa ghi (BR-36, BR-36b).
- **AC-SUP-05.2 (Warning):** Given tổng PO còn lại không đủ; When bấm "Đề xuất"; Then phân bổ tối đa số có, hiện khung "thiếu nguồn" kèm lượng thiếu và nút "Đưa vào danh sách cần mua" theo từng cặp. Hệ thống **không tự tạo đề nghị mua** (đặc tả 5.9).
- **AC-SUP-05.3 (Edge):** Given tuần đã qua hoặc chưa có ngày chốt; When bấm "Đề xuất"; Then báo "Tuần đã qua" hoặc "chưa có ngày chốt", không điền gì.
Nguồn: đặc tả 5.7, 5.9; BR-36, BR-36a, BR-36b, BR-36c; AC-T36.xx.

#### US-SUP-06: Lập và sửa kế hoạch giao thay nhà máy (backup) (F07) · `ĐÃ CÓ` (bước 10, 27/10/2026; đường dự phóng ở AC-SUP-06.1: bước 13, 27/10/2026)
**As a** PLANNER, **I want to** sửa và lưu kế hoạch giao của bất kỳ nhà máy nào khi người ở nhà máy vắng hoặc có sự cố, **So that** kế hoạch tiếp nhận không bị đứt.
- **AC-SUP-06.1 (Happy):** Given phạm vi `ALL`; When mở lưới tuần của nhà máy Bình Dương và lưu; Then ghi thành công, đường dự phóng cập nhật.
- **AC-SUP-06.2 (Audit):** Given kế hoạch của nhà máy Bình Dương do PLANNER lưu; When xem nhật ký; Then thấy tài khoản PLANNER và thời điểm (người tạo dòng ở `CreatedBy`; người sửa cuối ghi ở nhật ký, không thêm cột).
- **AC-SUP-06.3 (Error):** Given lỗi ở một dòng của lưới; When lưu; Then không dòng nào được ghi (cả lưới một transaction).
- **AC-SUP-06.4 (Happy, Q-062):** Given lưới tuần có nhiều dòng NCC/PO của một nguyên liệu; When lọc theo NCC hoặc gõ ô Tìm rồi sửa ô và Lưu; Then lưới vẫn sửa được, dòng bị ẩn không bị xóa (Lưu gửi đủ dòng của phạm vi Tuần + Nhà máy + Nguyên liệu), chặn xung đột 409 và cảnh báo của server giữ nguyên.
- **AC-SUP-06.5 (UX, Q-062):** Given đang lọc NCC hoặc có từ khóa; When xem lưới; Then thấy dải "Đang hiển thị X/Y dòng (Z dòng ẩn do bộ lọc). Lưu sẽ lưu cả dòng ẩn" kèm nút "Bỏ lọc" (bỏ lọc trả lại đủ dòng); nút "Đề xuất" ghi rõ tác động cả nháp, không chỉ phần đang hiện.
- **AC-SUP-06.6 (UX):** Given vừa Lưu và server trả cảnh báo "vượt PO còn lại" của cả tuần (có thể hàng chục dòng); When xem banner; Then banner mặc định thu gọn thành tiêu đề kèm số lượng và nút mở/đóng, danh sách mở ra nằm trong khung cuộn có chiều cao giới hạn, cảnh báo thuộc dòng vừa sửa xếp trước kèm nhãn "Vừa sửa", thanh lọc dính không che banner.
- **AC-SUP-06.7 (UX):** Given lưới tuần ở màn 1280px hoặc 1536px; When xem và sửa; Then bảng vừa khung (không cuộn ngang), nút "Xóa" ở cột cuối thấy đủ và bấm được; ở màn hẹp (375px) cho phép cuộn ngang nhưng cột Nhà máy · Nguyên liệu và cột hành động vẫn dính hai mép.
- **AC-SUP-06.8 (UX):** Given lưới tuần Kế hoạch giao; When xem ở 1280 px, 1536 px, 375 px; Then thanh tuần + lọc dùng `FilterCard` dính đầu trang (một hàng ở 1280 px; < 640 px: tuần luôn hiện, Nhà máy, NL, NCC, Tìm gập sau "Bộ lọc (n)", nút Đề xuất, Thêm dòng, Lưu luôn hiện), tên nguyên liệu hiện hai dòng với tooltip đủ "mã — tên", chip nhà máy cạnh mã; hành vi Q-062 (lọc NCC, Tìm chỉ ẩn dòng, Lưu gửi đủ dòng), API và lưới sticky giữ nguyên.
- **AC-SUP-06.9 (UX):** Given lưới tuần Kế hoạch giao ở màn dưới 1280px (375px, 768px, 1024px kể cả khi thanh bên mở); When mở trang; Then chỉ MỘT cột trái dính (Nhà máy · Nguyên liệu, 144px dưới 768px, 160px từ 768px; NCC · PO · ghi chú gộp thành dòng phụ của cột đó), cột Xóa không dính phải mà nằm cuối hàng cuộn cùng (thay cho "cột hành động dính mép" của AC-SUP-06.7 ở 375px), không ô nhập nào bị che, thấy ≥ 2 ô ngày ở 375px, ≥ 3 ở 768px, ≥ 4 ở 1024px không cuộn ngang; từ 1280px giữ hai cột trái + Xóa dính phải.
Nguồn: đặc tả 5.7; BR-26 → BR-26d; AC-07.01, AC-07.04.

#### US-SUP-07: Đề nghị mua (F08) · `ĐÃ CÓ` (bước 11, 26/10/2026)
**As a** PLANNER, **I want to** xem gợi ý, tạo, xuất Excel và cập nhật trạng thái đề nghị mua, **So that** bộ phận mua hàng tạo PO đúng cặp, đúng số lượng, đúng hạn.
- **AC-SUP-07.1 (Happy):** Given cặp có DOI 6,9, tiêu hao 100 kg/ngày, không có PO; When mở gợi ý; Then gợi ý 1.000 kg (BR-25, BR-25a).
- **AC-SUP-07.2 (Happy):** Given chọn nhiều gợi ý; When tạo và xuất Excel; Then mỗi đề nghị có mã duy nhất, trạng thái SENT; file đọc lại đúng số dòng và kg.
- **AC-SUP-07.3 (Happy):** Given đề nghị SENT; When đổi sang MATCHED kèm số PO; Then lưu; MATCHED, EXPIRED, CANCELLED là trạng thái cuối (BR-27a).
- **AC-SUP-07.4 (Error):** Given đổi sang MATCHED không có số PO hoặc đổi từ trạng thái cuối; When lưu; Then từ chối.
- **AC-SUP-07.5 (Happy):** Given đã chọn dòng ở tab Gợi ý; When bấm "Tạo đề nghị (N)"; Then mở hộp xác nhận tóm tắt số dòng, tổng kg, nhóm theo nhà máy và NCC, danh sách dòng sẽ gửi; chưa tạo đề nghị nào.
- **AC-SUP-07.6 (Edge):** Given hộp xác nhận đang mở; When bấm "Hủy" hoặc Esc; Then đóng, không gọi API tạo, vẫn giữ các dòng đã chọn; chỉ "Xác nhận tạo" mới gọi API (lỗi server vẫn hiện nguyên văn, AC-ALL-04.4).
- **AC-SUP-07.7 (Edge):** Given màn Đề nghị mua (ba tab: Gợi ý, Danh sách đề nghị, Danh sách cần mua) ở 1280, 1536 và 375 px; When mở và lọc; Then thanh tìm + bộ lọc nằm trong thẻ gọn (`FilterCard`, một hàng từ 1280px, dưới 640px gập thành nút "Bộ lọc (n)" như Vị thế, `AC-POS-01.13`, `.15`), bảng không còn khung bọc ngoài; tab Gợi ý không cuộn ngang ở 1280 và 1536 (cột DOI, tiêu hao/ngày, PO chưa giao, đang SENT ẩn mặc định, bật lại bằng nút Cột; số ngày bao phủ là dòng nhỏ dưới lượng BR-25), dòng ≤ 57px; tab Danh sách cần mua gộp nhà máy + mã NL + tên vào một ô như Vị thế; vùng chạm ≥ 40px ở 375px (`AC-ALL-07.15`), trang không cuộn ngang. Không đổi API, quyền, trạng thái, xác nhận tạo (`AC-SUP-07.5`, `.6`); giao diện không tính lại lượng gợi ý (G3).
- **AC-SUP-07.8 (Happy):** Given màn Đề nghị mua, tab Gợi ý, Danh sách đề nghị hoặc Danh sách cần mua; When bấm (hoặc Enter/Space khi dòng đang focus) vào một dòng, không phải ô chọn, ô nhập lượng/NCC/ngày, nút hay liên kết; Then mở panel chi tiết trượt từ phải (dùng chung `Drawer` với Vị thế, `AC-POS-01.3`): Gợi ý hiện nhà máy, NL, mức, DOI, tồn khả dụng, tiêu hao/ngày, PO chưa giao, đang SENT, lượng BR-25 và gợi ý, NCC, ngày cần, hết hàng dự kiến, "Đặt muộn nhất" (đọc từ `GET /position/detail` sẵn có, không tính lại, G3) kèm nút "Xem chi tiết cặp"; Danh sách đề nghị hiện mã, nhà máy, NL, lượng, NCC, trạng thái, số PO khớp (BR-27a), người tạo, ngày; Danh sách cần mua hiện lượng thiếu, ngày chốt, trạng thái, người thêm. Bấm ô chọn thì chỉ chọn dòng, không mở panel.
- **AC-SUP-07.9 (Edge):** Given panel chi tiết đang mở; When bấm ×, Esc hoặc nền mờ; Then đóng, trả focus về đúng dòng; bộ lọc, trang, sắp xếp và các dòng đã chọn của bảng giữ nguyên. Ở 375 px panel tràn chiều ngang, nút ≥ 40px; chữ qua i18n VI/EN, màu qua token (Sáng/Tối).
- **AC-SUP-07.10 (Security):** Given người thiếu `purchase-request.status` (hoặc `purchase-need.edit`), hoặc đề nghị/dòng không còn ở SENT/CHỜ; When mở panel; Then không có nút "Đổi trạng thái"; người có quyền thấy nút, bấm mở đúng hộp thoại hiện có của bảng (MATCHED cần số PO, hủy/bỏ phải xác nhận); đổi xong panel đóng và bảng tải lại. Không đổi API, SP, schema, quyền; không có đổi trạng thái hàng loạt (ngoài đặc tả, G6).
Nguồn: đặc tả 5.8, 6.4; AC-08.01 → AC-08.05.

#### US-SUP-08: Lịch sử nạp và cảnh báo của từng lần nạp (F03b) · `ĐÃ CÓ`
**As a** PLANNER, **I want to** xem danh sách các lần nạp và cảnh báo kiểm chéo, **So that** tôi biết dữ liệu nào đã nạp, ai nạp, có vấn đề gì.
- **AC-SUP-08.1 (Happy):** Given đã có lần nạp; When mở "Lịch sử nạp"; Then thấy loại, ngày chốt, người nạp, thời điểm, số dòng đọc, hợp lệ, lỗi; lọc, tìm, sắp xếp, phân trang.
- **AC-SUP-08.2 (Happy):** Given một lần nạp có cảnh báo; When mở chi tiết; Then thấy từng cảnh báo.
- **AC-SUP-08.3 (Security):** Given người thiếu `import.view`; When gọi; Then 403.
Nguồn: đặc tả 5.3.

#### US-SUP-09: Ghi đè ngưỡng theo cặp (F02b) · `ĐÃ CÓ` (bước 9, 26/10/2026)
**As a** PLANNER, **I want to** ghi đè ngưỡng cảnh báo, số ngày an toàn, định mức một chuyến cho từng cặp, **So that** mức cảnh báo phản ánh đặc thù của cặp.
- **AC-SUP-09.1 (Happy):** Given cặp A; When ghi đè Overstock = 60 và lưu; Then vị thế dùng 60 cho cặp A; xóa ghi đè → về mặc định.
- **AC-SUP-09.2 (Error):** Given giá trị vi phạm (BR-12a, SafetyDays 0–365, DeliveryDays 1–365, DeliveryQtyKg > 0); When lưu; Then 400, không ghi.
- **AC-SUP-09.3 (Warning, BR-12c):** Given `DeliveryQtyKg` lớn hơn nhu cầu tháng hiệu lực; When lưu; Then cảnh báo mềm, vẫn lưu.
Nguồn: đặc tả 5.2; BR-12, BR-12a, BR-12c, BR-35, BR-36a.

#### US-SUP-10: Danh sách cần mua (F08b) · `ĐÃ CÓ` (bước 15, 27/10/2026; chủ dự án duyệt Q-027, Q-028; CSDL, API, giao diện)
**As a** PLANNER, **I want to** ghi lại cặp thiếu nguồn từ nút "Đề xuất" vào một danh sách xem lại, **So that** không quên các cặp cần mua thêm.
- **AC-SUP-10.1 (Happy):** Given khung báo thiếu nguồn; When bấm "Đưa vào danh sách cần mua" cho một cặp; Then thêm dòng CHỜ với lượng thiếu tới hết 28 ngày dự phóng + mức an toàn (BR-34, BR-35, BR-36); lượng do server tính, không nhận từ client (Q-027).
- **AC-SUP-10.2 (Edge):** Given cặp đang CHỜ; When thêm lại; Then cập nhật lượng, không thêm dòng.
- **AC-SUP-10.3 (Happy):** Given dòng CHỜ; When đổi sang ĐÃ CHUYỂN hoặc BỎ; Then lưu trạng thái.
Bảng `fact_Purchase_Need`; quyền `purchase-need.view` (ADMIN, PLANNER), `purchase-need.edit` (PLANNER). Nhật ký: BR-53 (`purchase-need.add/.update/.status`). Nguồn: đặc tả 5.9; Q-027, Q-028.

#### US-SUP-11: Chọn file chốt cho dự báo (F03b) · `ĐÃ DUYỆT 08/11/2026` (Q-068 → Q-075; chưa code; kế hoạch `docs/plans/TASK-du-bao-chot-plan.md`)
**As a** PLANNER, **I want to** chọn file dự báo nào là file chốt của từng nhà máy trong tháng, **So that** vị thế tính trên đúng bản dự báo mà bộ phận lập Forecast đã chốt, kể cả khi một nhà máy đổi dự báo giữa tháng.
- **AC-SUP-11.1 (Happy):** Given tháng M có nhiều file dự báo và chưa ai chọn; When mở tab "Dự báo" ở Nạp dữ liệu; Then mỗi (tháng, nhà máy) hiện danh sách file đã nạp (ngày bản, ngày nạp, số cặp, tổng kg) và cột "Đang dùng" = **Mặc định** ở file có ngày bản lớn nhất **không sau ngày chốt đang xem** (BR-55). Bảng có phân trang (Tất cả, 50, 20, 10), sắp xếp, lọc, tìm.
- **AC-SUP-11.2 (Happy):** Given PLANNER chọn một file cũ làm file chốt của (M, F) và xác nhận; When ghi; Then thêm một dòng chọn (không sửa dòng cũ) có ngày hiệu lực trong tháng, "Đang dùng" đổi thành **Đã chọn**, vị thế của nhà máy F từ ngày hiệu lực dùng số của file đó, các nhà máy khác không đổi, ngày chốt trước ngày hiệu lực không đổi số, có dòng nhật ký `forecast.select` cũ/mới (BR-55, BR-57, BR-53).
- **AC-SUP-11.3 (Happy):** Given (M, F) đang "Đã chọn"; When bấm "Về mặc định" và xác nhận; Then thêm một dòng "về mặc định", "Đang dùng" quay về Mặc định, ghi nhật ký `forecast.reset`.
- **AC-SUP-11.4 (Security):** Given người thiếu `import.run` hoặc vai trò chỉ được gán một số nhà máy; When gọi chọn file chốt; Then 403 và không ghi gì; người thiếu `import.view` không xem được bảng (403).
- **AC-SUP-11.5 (Error):** Given (M, F) không có file ngày V, hoặc ngày hiệu lực ngoài tháng M; When gọi chọn; Then 404 hoặc 400, không ghi gì.
- **AC-SUP-11.6 (Edge):** Given file đã chọn có ngày bản **sau** ngày chốt đang xem; When xem vị thế ngày đó; Then dùng quy tắc mặc định cho ngày đó (giữ giới hạn ≤ C), giao diện báo "chưa tới ngày bản" (Q-074).
- **AC-SUP-11.7 (Happy/Error, 08/11/2026, Q-075 phần 3):** Given PLANNER có `import.run` và một file Forecast có nhiều nhà máy; When bấm “Chọn cho mọi nhà máy của file” (hoặc “Về mặc định cho mọi nhà máy của file” khi file đang “Đã chọn”) và xác nhận; Then hộp xác nhận nêu tháng, ngày bản, danh sách nhà máy sẽ đổi, ngày hiệu lực và hệ quả; giao diện gọi `PUT /imports/forecast/selection` lần lượt từng nhà máy (không thêm endpoint, mỗi nhà máy một dòng nhật ký), hiện tiến độ n/N và khóa nút khi đang chạy. Nút tắt kèm giải thích nêu rõ nhà máy chưa chọn được khi có nhà máy không `selectable`, hoặc thiếu `import.run`. Nhà máy lỗi (400/403/404/409) được báo rõ, nhà máy đã xong được giữ, có nút “Thử lại các nhà máy lỗi”; xong thì bảng tải lại. Xem trước tác động (Q-072) chưa làm.
Nguồn: yêu cầu chủ dự án 08/11/2026; BR-55, BR-56, BR-57, BR-53; quyền `import.run`, `import.view` (không thêm mã quyền).

#### US-SUP-12: Tải lại và xem nội dung file gốc từ lịch sử nạp (F03b) · `ĐÃ DUYỆT 14/11/2026` (yêu cầu trực tiếp của chủ dự án; theo TASK-046 của bản FE)
**As a** người có quyền xem lịch sử nạp (PLANNER, ADMIN), **I want to** tải lại đúng file Excel đã nạp và xem nội dung của nó ngay trên trang, **So that** đối chiếu số trên hệ thống với file gốc mà không phải tìm lại file trong máy người nạp hay trên máy chủ.
- **AC-SUP-12.1 (Happy, lưu file):** Given nạp thành công (Master, Forecast, hoặc bộ 5 file: mỗi file một lần nạp); When SP trả BatchID; Then file gốc nằm ở `<IMPORT_RAW_DIR>/<BatchType>/<BatchID>_<tên file gốc đã làm sạch>` (như bản FE). Trước khi gọi SP file được lưu tạm `<BatchType>/_tmp/<SHA-256>.xlsx` (lỗi ghi → dừng, chưa đụng CSDL); đổi tên sau khi có BatchID lỗi → ghi log cảnh báo, lần nạp vẫn thành công, file vẫn tìm được theo checksum.
- **AC-SUP-12.2 (Happy, tải lại):** Given lần nạp có file trên đĩa; When bấm "Tải file gốc" ở dòng lịch sử (gọi `GET /imports/:batch/file`); Then trình duyệt tải về đúng nội dung đã nạp (từng byte), tên file là tên gốc lúc nạp.
- **AC-SUP-12.3 (Happy, xem nội dung):** Given lần nạp có file trên đĩa; When bấm "Xem nội dung" (gọi `GET /imports/:batch/content`); Then hộp xem hiện danh sách sheet, sheet đang xem (mặc định sheet đầu), dòng tiêu đề và các dòng dữ liệu **giá trị thô** (không trả công thức); có tìm kiếm trong sheet và phân trang Tất cả / 50 / 20 / 10.
- **AC-SUP-12.4 (Edge, file cũ):** Given lần nạp trước thay đổi này (file lưu tên `<BatchType>/<SHA-256>.xlsx`) hoặc file còn ở `_tmp`; When tải hoặc xem; Then server tìm theo `FileChecksum` của lần nạp và trả đúng file. Mọi đường dẫn do server tự dựng từ dữ liệu của lần nạp, tên file không thể thoát khỏi `IMPORT_RAW_DIR` (path traversal).
- **AC-SUP-12.5 (Error):** Given lần nạp không tồn tại, hoặc file không còn trên đĩa; When tải hoặc xem; Then 404 với thông báo rõ; giao diện báo "File gốc không còn trên máy chủ", không lỗi trang.
- **AC-SUP-12.6 (Security):** Given chưa đăng nhập → 401; người thiếu `import.view` → 403 và không thấy nút. Lần nạp không gắn nhà máy nên không lọc phạm vi nhà máy (như `GET /imports`). Tải và xem là thao tác chỉ đọc, không ghi nhật ký (như bản FE).
Nguồn: yêu cầu chủ dự án 14/11/2026; bản FE TASK-046 (chủ dự án duyệt 19/10/2026): `LocalRawFileStorage.ts`, `DownloadImportFileService.ts`, `GetImportFileContentService.ts`, `ExcelViewerModal.tsx`. Không thêm BR, không thêm mã quyền (tải phần đang xem dùng quyền xem, hợp Q-078).

### PHÂN HỆ 3: ĐIỀU PHỐI VIÊN NHÀ MÁY (`FACTORY`, Local Execution)

#### US-LOC-01: Lập và điều chỉnh kế hoạch giao tuần của nhà máy (F07) · `ĐÃ CÓ` (bước 10, 27/10/2026; đường dự phóng 28 ngày ở AC-LOC-01.1: bước 13, 27/10/2026) · `ĐỔI QUYỀN` (FACTORY thêm `delivery-plan.edit`, xong ở bước 5a)
**As a** điều phối viên nhà máy, **I want to** nhập và lưu số lượng tiếp nhận theo ngày trên lưới tuần cho nhà máy mình, **So that** nhà cung cấp biết lịch giao và nhà máy bố trí bến bãi.
- **AC-LOC-01.1 (Happy):** Given được gán nhà máy Bình Dương; When nhập lượng (tấn, tối đa 3 số lẻ) vào các ngày Thứ 2 → Thứ 7 và bấm "Lưu kế hoạch"; Then ghi cả lưới trong một transaction, đường dự phóng 28 ngày cập nhật.
- **AC-LOC-01.2 (Security):** Given chỉ được gán Bình Dương; When gửi API lưu kế hoạch nhà máy Đồng Nai; Then 403.
- **AC-LOC-01.3 (Warning, BR-26d):** Given PO còn lại 3.000 kg; When tổng kế hoạch sau ngày chốt vượt 3.000 kg; Then **cảnh báo** vượt hạn mức, **vẫn cho lưu** (chủ dự án chốt 10/10/2026, giữ BR-26d; Q5).
- **AC-LOC-01.4 (Error):** Given lượng ≤ 0 hoặc quá 3 số lẻ hoặc trùng khóa khi có PO; When lưu; Then 400 hoặc 409, không dòng nào được ghi.
- **AC-LOC-01.5 (Happy):** Given dòng đã lưu và đã có phiếu nhận; When tải lại; Then thấy đã nhận theo ngày nhận thực tế và còn thiếu (BR-26b).
Nguồn: đặc tả 5.7; BR-26 → BR-26d; AC-07.01 → AC-07.04. Ghi chú: BR-26c phải đổi "sửa: ADMIN, PLANNER" thành "sửa: PLANNER, FACTORY (nhà máy được gán)".

#### US-LOC-02: Khóa hàng nghi ngờ chất lượng và mở khóa (F06) · `ĐÃ CÓ` (bước 8)
**As a** điều phối viên nhà máy, **I want to** khóa số lượng nguyên liệu nghi ngờ chất lượng kèm lý do và mở khóa khi kiểm định đạt, **So that** hàng lỗi không bị xuất nhầm và tồn khả dụng phản ánh đúng.
- **AC-LOC-02.1 (Happy):** Given tồn thực tế (SOH) 4.000 kg, khả dụng 4.000 kg; When khóa 1.000 kg kèm lý do; Then lưu lệnh, khả dụng còn 3.000 kg, DOI và mức tính lại.
- **AC-LOC-02.2 (Happy):** Given lệnh khóa 1.000 kg; When mở khóa với ngày kết thúc (≥ ngày bắt đầu) và ghi chú; Then giải phóng, hoàn tồn khả dụng, ghi người mở và thời điểm (BR-28).
- **AC-LOC-02.3 (Error, BR-28a):** Given SOH chỉ còn 600 kg; When khóa 1.000 kg (tổng lệnh đang khóa cộng lệnh mới vượt SOH); Then 400 kèm số kg tối đa còn khóa được, không tạo lệnh. Chưa có số tồn → không khóa.
- **AC-LOC-02.4 (Error):** Given lệnh đã mở khóa; When mở khóa lần nữa; Then 409. Lệnh không tồn tại → 404.
- **AC-LOC-02.5 (Security):** Given nhà máy ngoài phạm vi; When khóa; Then 403.
Nguồn: đặc tả 5.6, 6.5; BR-28, BR-28a; AC-06.01 → AC-06.05.

#### US-LOC-03: Sửa tay nhu cầu tháng (F04b) · `ĐÃ CÓ` (bước 12, 27/10/2026) · `ĐỔI QUYỀN` (FACTORY thêm `demand-override.edit`)
**As a** điều phối viên nhà máy, **I want to** ghi đè nhu cầu tháng cho nhà máy mình khi có sự cố hoặc tăng ca đột xuất, **So that** DOI phản ánh đúng tiêu thụ thực tế.
- **AC-LOC-03.1 (Happy):** Given nhà máy có thay đổi sản xuất; When nhập nhu cầu tháng (kg ≥ 0), **lý do** và ngày áp dụng rồi Lưu; Then DOI tính lại, có cờ "nhu cầu sửa tay", lưu người sửa và thời điểm (BR-05a, BR-05b).
- **AC-LOC-03.2 (Error):** Given giá trị âm; When Lưu; Then 400 "Nhu cầu phải là số không âm", không ghi.
- **AC-LOC-03.3 (Error):** Given thiếu lý do; When Lưu; Then 400 (lý do bắt buộc).
- **AC-LOC-03.4 (Edge):** Given mỗi lần sửa hoặc bỏ; When xem lịch sử; Then mỗi lần là một dòng mới, không sửa dòng cũ (G2a).
- **AC-LOC-03.5 (Security):** Given nhà máy ngoài phạm vi; When sửa; Then 403.
Nguồn: đặc tả 5.4; BR-05a, BR-05b.

#### US-LOC-04: Theo dõi điều chuyển nội bộ (TO) · `ĐÃ CÓ` (PR #8)
**As a** điều phối viên nhà máy, **I want to** xem các TO mà nhà máy tôi là kho đi hoặc kho đến, **So that** tôi nắm hàng đang đi đường để chủ động tiếp nhận.
- **AC-LOC-04.1 (Happy, BR-45, BR-46):** Given TO từ Bình Dương sang Đồng Nai; When điều phối viên Bình Dương hoặc Đồng Nai mở "Điều chuyển"; Then thấy số TO, nguyên liệu, kho đi, kho đến, trạng thái, ngày xuất, ngày nhận, Kg xuất, Kg nhận, ở chế độ chỉ đọc.
- **AC-LOC-04.2 (Security):** Given người chỉ được gán nhà máy khác; When xem chi tiết TO không liên quan; Then 403.
- **AC-LOC-04.3 (Tracking, BR-44):** Given TO đã xuất, chưa nhận, tuổi đi đường ≥ `TransitAlertDays` (mặc định 7); When xem danh sách; Then gắn cờ "Đi đường lâu".
- **AC-LOC-04.4 (Rule, BR-47):** Given dữ liệu TO; When hiển thị; Then chỉ dùng Kg xuất và Kg nhận (không hao hụt); không hiển thị `PostedQtyKg`, `ScrappedQtyKg`.
Nguồn: BR-42 → BR-47; `docs/plans/TASK-TO-plan.md`.

### PHÂN HỆ 4: CẤP QUẢN LÝ (`VIEWER`)

#### US-VIE-01: Giám sát tổng thể Bảng điều khiển (F05) · `ĐÃ CÓ` (bước 7, 26/10/2026)
**As a** cấp quản lý, **I want to** xem tổng quan số cặp theo mức, ma trận Nhà máy × Nguyên liệu và tồn bị khóa, **So that** tôi nắm nguy cơ đứt hoặc dư hàng để chỉ đạo.
- **AC-VIE-01.1 (Happy):** Given đăng nhập `VIEWER`; When mở Bảng điều khiển; Then thấy số cặp theo mức (Nguy cấp, Cảnh báo, Cân bằng, Tồn dư), ma trận tô màu theo mức kèm DOI, ô "Tồn bị khóa" (số cặp, tổng kg), cờ dữ liệu, ngày chốt và lần nạp gần nhất; tất cả chỉ đọc.
- **AC-VIE-01.2 (Happy):** Given ma trận; When bấm ô mức hoặc ô cặp; Then bảng vị thế lọc theo mức hoặc cặp (giữ bộ lọc).
- **AC-VIE-01.3 (Consistency):** Given cùng bộ lọc; When so tổng các ô mức với bảng vị thế; Then bằng nhau.
- **AC-VIE-01.4 (Security):** Given `VIEWER`; When gửi API thêm, sửa, xóa; Then 403 (nút tương ứng không hiện).
Nguồn: đặc tả 5.5; AC-05.01 → AC-05.04. Bỏ khỏi bản nháp: "tiến độ tiếp nhận xe hàng" (Q9). "Tỷ lệ hàng bị khóa" không đưa vào (Q-017 `CONFIRMED` 26/10/2026).

#### US-VIE-02: Xem bảng vị thế (chỉ đọc) · `ĐÃ CÓ` (bước 6, 26/10/2026)
**As a** cấp quản lý, **I want to** xem bảng vị thế và chi tiết cặp của mọi nhà máy, **So that** tôi kiểm chứng số liệu sau khi xem tổng quan.
- **AC-VIE-02.1 (Happy):** Given `VIEWER`; When mở vị thế; Then thấy mọi nhà máy, lọc, tìm, sắp xếp, phân trang.
- **AC-VIE-02.2 (Security):** Given chi tiết cặp; When `VIEWER` xem; Then không có nút sửa nhu cầu, khóa, kế hoạch; API ghi trả 403.

#### US-VIE-03: Xem tồn bị khóa, kế hoạch giao và TO (chỉ đọc) · `ĐÃ CÓ` phần TO và phần khóa; kế hoạch giao `ĐÃ CÓ` (bước 10, 27/10/2026)
**As a** cấp quản lý, **I want to** xem tồn bị khóa, kế hoạch giao và điều chuyển nội bộ, **So that** tôi theo dõi hàng bị giữ, lịch tiếp nhận và hàng đang đi đường.
- **AC-VIE-03.1 (Happy):** Given `VIEWER`; When mở "Tồn bị khóa", "Kế hoạch giao", "Điều chuyển"; Then thấy dữ liệu mọi nhà máy, chỉ đọc.
- **AC-VIE-03.2 (Security):** Given `VIEWER`; When khóa hàng, lưu kế hoạch hoặc gọi API ghi; Then 403.

## IV. Bảng truy vết: story → chức năng → quyền → bước

Truy vết từng AC → BR → test: `TRUY-VET-AC.md` (WP3).

| Story | Chức năng (đặc tả) | Mã quyền | Bước lộ trình (E.3) |
|---|---|---|---|
| ALL-01, ALL-02 | F01 Xác thực | (mọi người đã đăng nhập) | 1 (đã có) |
| ALL-04, ALL-05 | Giao diện đa ngôn ngữ, sáng/tối (M12) | Không có mã quyền (lựa chọn trên máy, Q-059) | Task i18n T1 → T4 (`docs/plans/TASK-I18N-plan.md`) |
| ALL-06, ALL-07 | Giao diện thương hiệu LHU, phẳng, sidebar (M13) | Không có mã quyền (chỉ đổi hiển thị, Q-060); mục sidebar giữ mã `*.view` hiện có | Mốc UI M1 → M4 (`docs/plans/TASK-UI-BRAND-plan.md`) |
| POS-01 | F04 Vị thế | `position.view` | 6 |
| POS-02 | F04 cờ, BR-48 → BR-51 | `position.view`, `dashboard.view` | BR-48 đã có; 12 |
| POS-03 (duyệt 14/11) | F04 xuất Excel | `position.view` (Q-078, không thêm mã) | Trước 20/11 |
| DEL-01, DEL-02 (duyệt 14/11) | F07 xuất Excel, chụp lịch gửi NCC | `delivery-plan.view` (Q-078, không thêm mã) | Trước 20/11 |
| ADM-01, ADM-02 | F01 Tài khoản | `user.view`, `user.create`, `user.update`, `user.delete` | 2 (đã có) |
| ADM-03 | Nhật ký | `audit.view` (mới) | 14 |
| ADM-04 | F01c Phân quyền | `role.view`, `role.manage` | 14 |
| ADM-05 | F02b Cấu hình, thuộc tính | `system-config.edit`, `material.edit`, `supplier.edit` | 9 |
| SUP-01 | F03a Nạp Master | `import.run` | 4 (đã có) |
| SUP-02 | F02 Theo dõi cặp | `factory-material.edit` | 9 |
| SUP-03, SUP-04, SUP-08 | F03b Nạp ngày chốt, Forecast, lịch sử | `import.run`, `import.view` | 5 |
| SUP-11 (đã duyệt, chưa code) | F03b Chọn file chốt dự báo | `import.run`, `import.view` (không thêm mã) | 6 |
| SUP-12 (duyệt 14/11) | F03b Tải lại, xem file gốc | `import.view` (không thêm mã) | Trước 20/11 |
| SUP-05 | F07, F04c Đề xuất lịch | `delivery-plan.edit` | 13 |
| SUP-06, LOC-01 | F07 Kế hoạch giao | `delivery-plan.view`, `delivery-plan.edit` | 10 |
| SUP-07 | F08 Đề nghị mua | `purchase-request.*` | 11 |
| SUP-09 | F02b Ngưỡng theo cặp | `threshold.edit` | 9 |
| SUP-10 | F08b Danh sách cần mua | `purchase-need.*` (đề xuất) | 15 |
| LOC-02 | F06 Tồn bị khóa | `block.view`, `block.create`, `block.release` | 8 |
| LOC-03 | F04b Sửa tay nhu cầu | `demand-override.edit` | 12 |
| LOC-04, VIE-03 (TO) | TO | `transfer.view` | Đã có (PR #8) |
| VIE-01 | F05 Bảng điều khiển | `dashboard.view` | 7 |
| VIE-02, VIE-03 | F04, F06, F07 chỉ đọc | `position.view`, `block.view`, `delivery-plan.view` | 6, 8, 10 |

## V. Kiểm tra theo chuẩn của PDF "6 bước"

| Tiêu chí | Kết quả |
|---|---|
| Mỗi actor có 3 đến 5 story | ADMIN 5, PLANNER 10 (vượt 5: nhiều chức năng; SUP-10 `PROPOSED`), FACTORY 4, VIEWER 3, dùng chung 9 (ALL-01 → ALL-07, POS-01, POS-02; từ 01/11/2026 thêm ALL-03, ALL-04, ALL-05; từ 03/11/2026 thêm ALL-06, ALL-07) |
| Đúng mẫu "As a, I want to, So that" | Đạt, 100% |
| 100% có AC Given-When-Then, có Happy và Error | Đạt: mọi story có ít nhất 1 Happy và 1 Error hoặc Security hoặc Edge |
| Có actor hệ thống (Secondary) | Đạt: mục I.2 |
| Mỗi story truy vết được tới chức năng và quyền | Đạt: mục IV |

## VI. Quyết định chủ dự án đã chốt (25/10/2026) và điểm còn mở

| Q | Quyết định | Áp vào |
|---|---|---|
| Q1 | Giữ mã `PLANNER`, `FACTORY`; SUP/LOCAL Execution chỉ là tên nghiệp vụ | Mục I.1 |
| Q2 | ADMIN tách khỏi nghiệp vụ điều phối | Mục II, A4 |
| Q3 | FACTORY lập kế hoạch giao, sửa nhu cầu, bấm "Đề xuất" trong nhà máy được gán; PLANNER vẫn sửa mọi nhà máy | US-LOC-01, US-LOC-03 |
| Q4 | PLANNER bật/tắt theo dõi cặp; cảnh báo hai bước khi còn PO Pending (BR-52) | US-SUP-02 |
| Q5 | Giao vượt PO: cảnh báo vẫn lưu (giữ BR-26d) | US-LOC-01 |
| Q6 | Nạp xong, màn hình tính từ dữ liệu thô | US-SUP-04 |
| Q7 | Nhật ký cũ/mới ghi JSON trong `Detail`, cho 4 nhóm hành động; không đổi schema | US-ADM-03 |
| Q8 | Mật khẩu tạm hiện trên giao diện, không gửi email | US-ADM-01 |
| Q9 | Bỏ "tiến độ xe hàng"; "tỷ lệ bị khóa" chưa đưa vào | US-VIE-01 |
| Q10 | Thêm story cho VIEWER (xem vị thế, xem khóa, kế hoạch, TO) | US-VIE-02, US-VIE-03 |
| Q11 | Agent soạn nháp story còn thiếu, chủ dự án duyệt | File này |
| Q12 | Thêm 3 actor Secondary | Mục I.2 |
| Q13 | Bổ sung đánh giá khả thi 3 góc và kết quả mong đợi có số đo (còn chờ số liệu) | Đặc tả 1.1 |
| Q14 | Thêm 3 sơ đồ luồng: kế hoạch giao, khóa/mở khóa hàng, TO | Đặc tả 6.7 → 6.9 |
| Q15 | Hợp nhất vào đặc tả bản 1.3; đổi mã AC thành `AC-<US>-<n>` | Đặc tả, mục 0 |
| Q16 | Tách task "cập nhật ma trận quyền và BR" làm trước F04, F05; hoãn việc A (Hybrid) | `KE-HOACH-XAY-DUNG-LAI.md` |

Đã chốt ngày 26/10/2026 (WP0, `docs/open-questions.md`): Q-017 không đưa "tỷ lệ hàng bị khóa" vào Bảng điều khiển; Q-018 duyệt ma trận quyền (ADMIN giữ quyền xem); Q-019 nạp một bộ 5 file ≤ 20 giây, 10 người dùng đồng thời; Q-021 mặc định BR-49 → BR-51 là 60 ngày, 20 ngày, 30%.
Đã chốt ngày 01/11/2026 (Q-059): giao diện song ngữ VI/EN tự viết (không thêm thư viện) và nút sáng/tối ba trạng thái; thêm `US-ALL-04`, `US-ALL-05` (15 AC).
Đã chốt ngày 03/11/2026 (Q-060): nhận diện thương hiệu ĐH Lạc Hồng (ba màu đặc, thiết kế màu hai tầng ở `brand.css`, Roboto tự lưu, giao diện phẳng 4px, logo ở header) và khung điều hướng sidebar; thêm `US-ALL-06`, `US-ALL-07` (25 AC). Làm theo mốc M1 → M4, mỗi mốc chủ dự án duyệt.
Còn mở: thời gian dự phòng debug (Q-019); số nguyên liệu bản thật (Q-009, chốt khi có file Master thật); BR-52 và US-SUP-10 vẫn `PROPOSED`.
