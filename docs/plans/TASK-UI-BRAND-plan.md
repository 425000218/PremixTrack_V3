# TASK-UI-BRAND — Giao diện thương hiệu ĐH Lạc Hồng, phẳng, sidebar (kế hoạch, 03/11/2026)

Nguồn: `docs/open-questions.md` Q-060 (chủ dự án chốt 03/11/2026), `docs/lich-su/tien-do-lich-su.md` mục 3z5 (yêu cầu gốc), `docs/chuyen-giao/USER-STORIES.md` (`US-ALL-06`, `US-ALL-07`), `docs/modules/M13-giao-dien-thuong-hieu.md`, đặc tả mục 9 và 11, `docs/chuyen-giao/TRUY-VET-AC.md` mục 3d, `docs/flows/USER-FLOWS.md` UF-16, `.agent/rules.md`.
Hạn: đóng băng code 09/11/2026 (Q-019). Một mốc = một nhánh = một PR vào `dev`; **M0 (nhánh `chore/story-ui-brand`, PR chứa file này) chỉ có tài liệu**, M1 → M4 là mốc code. Mỗi mốc chủ dự án duyệt rồi mới sang mốc sau.

## 1. Vì sao làm, làm gì
Giao diện hiện dùng bảng màu mặc định của Tailwind (417 chỗ `slate-`, 67 `sky-`, 215 màu trạng thái, 13 bo lớn, 5 bóng, 0 gradient, 0 mã màu cố định; đo 03/11/2026), chưa mang nhận diện của trường, menu ngang gây Header 2 hàng ở 375px. Chủ dự án chốt (Q-060): màu theo logo ĐH Lạc Hồng (ba màu đặc, hai chủ đề), Roboto tự lưu, phẳng 4px, logo ở header, điều hướng sidebar; **thiết kế màu hai tầng để sau này đổi ba màu chính chỉ sửa một file `client/src/theme/brand.css`**. Không đổi nghiệp vụ, hành vi, API, quyền, SP, schema; không thêm thư viện.

## 2. Điều kiện sẵn sàng (Definition of Ready), kiểm 03/11/2026
| Điều kiện | Tình trạng |
|---|---|
| Gói module đủ 10 mục | M13 viết ở M0; chờ chủ dự án duyệt PR của M0 |
| Story, AC có mã, trỏ BR và quyền | `US-ALL-06` (13 AC), `US-ALL-07` (12 AC); không có BR (đặc tả 9, 11); không mã quyền mới |
| `NEEDS_CONFIRMATION` chặn | Không (Q-060 `CONFIRMED`). Các điểm cần đọc lại ở mục 9; **hai điểm có thể chặn M1/M2: file font Roboto (mục 9.1) và file logo gốc (mục 9.2)**, phần còn lại làm được độc lập |
| Mã quyền trong ma trận | Không cần mã mới (sidebar dùng `*.view` hiện có) |
| Chủ dự án duyệt Gói module | Chờ PR của M0 |
Thư viện: **không thêm** (`DANH-SACH-CONG-NGHE-XIN-DUYET.md` không đổi; Ant Design và UI kit đã loại ở Q-060).

## 3. Thiết kế (tóm tắt; chi tiết I-P-O ở M13 mục 3)
- **Hai tầng màu trong `brand.css`:** tầng gốc 6 giá trị (3 sáng + 3 tối) cộng 4 trung tính (nền, chữ); tầng vai trò (`primary`, `accent`, `highlight`, `surface`, `fg`, `line`…) chỉ là `var(--…)` về tầng gốc. Hex chỉ xuất hiện ở tầng gốc (và khối ngữ nghĩa); test tĩnh chặn nơi khác. Tên vai trò được đưa vào Tailwind bằng `@theme inline` (Tailwind 4 cấu hình bằng CSS, không `tailwind.config.js`), nên `bg-primary`, `text-fg`, `border-line` dùng được và biến thể `dark:` vẫn chạy theo lớp `dark` hiện có (`@custom-variant dark` ở `index.css` giữ nguyên).
- **Chuyển tiếp không đập đi xây lại:** M1 ghi đè thang `sky` và `slate` của Tailwind bằng `@theme` (pha từ `--brand-blue` và `--ink`/`--paper`), nên 484 chỗ cũ tự đổi sang màu mới ngay M1; M3, M4 đổi dần sang tên vai trò; test lớp màu thô có danh sách miễn trừ **chỉ giảm, về 0 ở cuối M4**. Lợi ích phụ: nếu phải cắt M4 (mục 7), các trang chưa dọn vẫn đúng màu thương hiệu.
- **Vàng chỉ làm nền** (1,98:1 trên trắng): `highlight` luôn kèm `highlight-fg` (`#1E2A3F`, 7,26:1). Tối: nền xanh nhạt/đỏ nhạt dùng chữ `#101826` (7,97 / 6,08), không chữ trắng (2,23 trên xanh nhạt).
- **Badge mức cảnh báo** (chủ dự án chốt thêm 03/11/2026): chỉ ba màu thương hiệu + xám qua các vai `level-critical|warning|balanced|overstock|none` trỏ về màu gốc; phân biệt bằng nhãn chữ **và** biểu tượng riêng, không chỉ màu; `accent` ngoài badge chỉ cho chỉ báo chọn, không tô nền nút hành động. Thông báo (lỗi, cảnh báo, thành công) còn lại ở khối ngữ nghĩa riêng (đề xuất, mục 9.7). **Header tối ở chế độ tối, logo trong ô nền trắng.**
- **Font:** `@font-face` cùng nguồn từ `client/public/fonts/` (hợp với CSP `font-src 'self'` nếu server phục vụ giao diện, task deploy b23). **Sidebar:** hàm thuần `visibleMenu` ở `layout/menu.ts`, trạng thái thu gọn chỉ trong React state (không khóa `localStorage` thứ ba), ngăn kéo tự viết bằng API trình duyệt (focus, Esc, khóa cuộn), biểu tượng SVG tự viết.
- **Tránh đụng file giữa các mốc:** mỗi mốc chỉ sửa thư mục của mình (bảng mục 4); danh sách miễn trừ của test chia khối theo mốc/nhóm để hai PR M4 không sửa chung hàng.

## 4. Các mốc code

### M1 — Token + Roboto · nhánh `feat/b24-ui-token` (làm trước, chặn M2, M3, M4)
- **Chạm:** `client/src/theme/brand.css` (mới: tầng gốc, vai trò, trung tính phụ, khối ngữ nghĩa, `@theme inline`, ghi đè `sky`/`slate`, `--radius` 4px, `@font-face`), `client/src/index.css` (`@import './theme/brand.css'`, nền/chữ của `body` theo vai trò, bỏ quy tắc `.text-slate-400` tạm thời nếu thang mới đủ tương phản), `client/public/fonts/` (woff2 + `README.md` ghi nguồn, giấy phép), `client/index.html` (nếu cần `<link rel="preload">` font cùng nguồn). Test mới ở `server/tests/unit/`: `uiBrandTokens`, `uiBrandContrast`, `uiFlatStyle`, `uiBrandAssets` (khung, danh sách miễn trừ khởi đầu = số hiện có). **Không sửa component hay trang.**
- **Font:** kiểm nguồn và giấy phép **SIL OFL 1.1** của Roboto (bản `@fontsource/roboto`; không phải Apache-2.0); **không tải từ nguồn không rõ**. Cần file woff2 cho 400 và 700 (thêm 500 nếu dùng), có tập ký tự tiếng Việt. Nếu chưa có file hợp lệ, đây là điểm cần **chủ dự án cung cấp** (hoặc duyệt từng lệnh tải từ nguồn chính thức, xem mục 9.1); M1 làm phần còn lại với `system-ui` làm dự phòng rồi nhận font sau.
- **AC kiểm:** `AC-ALL-06.1 → .3`, `.5` (khởi tạo), `.6`, `.7` (cặp token), `.8` (cặp), `.11`, `.12`, `.13`.
- **Bàn giao:** đo bằng trình duyệt thật toàn bộ màn hình (script) vì ghi đè `sky`/`slate` đổi màu cả ứng dụng; liệt kê cặp chữ/nền dưới ngưỡng (nếu có) để M3, M4 xử lý.

### M2 — Khung: header, logo, sidebar · nhánh `feat/b25-ui-khung` (sau M1)
- **Chạm:** `client/src/layout/` (`AppLayout.tsx`, `Sidebar.tsx`, `menu.ts`, `navIcons.tsx`, `BrandLogo.tsx`, `UtilityCluster.tsx`, `RouteGuards.tsx` chỉ nếu cần bố cục), `client/src/auth/LoginPage.tsx` (logo, cụm tiện ích), `client/public/brand/` (logo), `client/src/i18n/messages/layout.ts` và `auth.ts` (nhãn nhóm, `alt`, `aria-label`, đủ `vi` và `en`), test `uiShellMenu`. **Trước khi sửa:** đo số mục menu của bốn vai trò bằng tài khoản thật, ghi làm đáp án (QA T4 ghi 12/9/7/7).
- **Logo:** chủ dự án chỉ có hai ảnh webp (bản ngang, bản dọc) gửi trong chat; M2 chép vào `client/public/brand/logo-lhu.*` (tên dự kiến). Nếu chủ dự án cung cấp SVG hoặc PNG nền trong suốt thì dùng bản đó; `alt` song ngữ; kích thước theo breakpoint; rà quyền dùng logo trường trước khi public (`docs/lich-su/tien-do-lich-su.md` mục 3).
- **AC kiểm:** `AC-ALL-06.9`, `AC-ALL-07.1 → .12`, `AC-ALL-06.12`, `.13`; `AC-ALL-05.6` siết thành `AC-ALL-07.6`.

### M3 — Component · nhánh `feat/b26-ui-component` (sau M1; làm sau M2 vì cùng Header/Dialog dễ lẫn, không chung file nên có thể đổi thứ tự nếu chủ dự án muốn)
- **Chạm:** `client/src/ui/` (`styles.ts`: `INPUT`, `BUTTON`, `BUTTON_PRIMARY`, `BUTTON_DANGER`, `CARD`, `ALERT_*`; `DataTable.tsx`; `Dialog.tsx`; thêm `LevelBadge.tsx`), `client/src/theme/brand.css` (bổ sung khối ngữ nghĩa nếu cần), `client/src/auth/ChangePasswordDialog.tsx` (theo Dialog). **Không sửa thư mục màn hình** (còn dùng lớp cũ qua thang ghi đè cho đến M4).
- Giữ nguyên hành vi `DataTable` (phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm). Nút chính chuyển `bg-primary text-primary-fg` (tối: nền `#8FAEEA`, chữ `#101826`); viền ô nhập `line-strong` (≥ 3:1); focus ring `primary`.
- **AC kiểm:** `AC-ALL-06.4` (giảm), `.5`, `.7`, `.8`, `.10`, `.12`, `.13`.

### M4a — Nhóm vị thế · nhánh `feat/b27-ui-trang-vi-the` (sau M3; song song M4b được, không chung file)
Thư mục (số file, số dòng, `slate-`/`sky-`, đo 03/11/2026): `dashboard/` (2, 413, 21/4), `position/` (7, 1.358, 66/20), `delivery-plans/` (4, 1.036, 12/0), `purchase-requests/` (8, 1.176, 28/7). Thay `positionUi.tsx` `LEVEL_CLASS`/`LevelBadge` bằng `ui/LevelBadge`; bỏ bo lớn/bóng; khối miễn trừ "vị thế" về 0. Màn đặc biệt để kiểm: Kế hoạch giao (lưới tuần, nháp), Chi tiết vị thế (biểu đồ dự phóng, màu đường), Đề nghị mua (tab, hộp thoại đổi trạng thái).

### M4b — Nhóm quản trị · nhánh `feat/b28-ui-trang-quan-tri` (sau M3; song song M4a)
Thư mục: `catalog/` (6, 1.555, 42/3), `imports/` (8, 1.215, 80/3), `blocks/` (3, 445, 6/0), `transfers/` (3, 409, 16/8), `users/` (3, 654, 15/0), `roles/` (3, 529, 30/6), `audit/` (3, 355, 20/0), `data-freshness/` (2, 52), `home/` (1, 50), `health/` (1, 108, 16/0), phần còn lại của `auth/`. Khối miễn trừ "quản trị" về 0; **xóa ghi đè `sky`/`slate`** (M4b là mốc cuối nên làm sau cùng khi M4a đã vào `dev`; nếu hai PR vào `dev` lệch nhau thì xóa ghi đè ở PR sau). Ma trận quyền (`roles/`) giữ cuộn trong khung.

## 5. Kiểm giao diện thật cho từng mốc (không có test tự động thay thế)
**Ma trận:** trang × {VI, EN} × {Sáng, Tối} × {375×812, 768×1024, 1280×800}. Trang (theo ma trận 13 màn của QA T4): Đăng nhập, Bảng điều khiển `/`, Vị thế `/position`, Chi tiết cặp, Tồn bị khóa, Kế hoạch giao, Đề nghị mua, Danh mục, Nạp dữ liệu, Điều chuyển, Tài khoản, Phân quyền, Nhật ký, Tài khoản của tôi (`/home`), trang "không có quyền". Tài khoản thử: `admin`, `demo_planner`, một tài khoản FACTORY và một VIEWER. Dùng tài khoản có sẵn; nếu phải tạo thêm (màn Tài khoản) thì ghi vào `docs/tien-do.md` mục 4 (tài khoản đã có nhật ký không xóa được, chỉ khóa; D3), vì `docs/lich-su/tien-do-lich-su.md` mục 4 (dòng 22 cũ) đã nhắc dọn các tài khoản thử còn lại.
| Mốc | Phạm vi trình duyệt thật | Đo bắt buộc |
|---|---|---|
| M1 | **Mọi màn** (vì ghi đè thang màu đổi cả ứng dụng), chụp ảnh tập con: Đăng nhập, Vị thế, Danh mục, Phân quyền | tương phản mọi phần tử chữ ở hai chủ đề; `scrollWidth ≤ clientWidth`; request font toàn cùng nguồn; `document.fonts.check` ký tự có dấu; đổi `--brand-blue` rồi `--primary` ngay trong trình duyệt, đo màu nút/liên kết/focus ở ≥ 3 trang (AC-ALL-06.2) |
| M2 | Đăng nhập + mọi màn ở 3 độ rộng cho 4 vai trò (menu), tập con ảnh | số mục sidebar 4 vai trò; Header 1 hàng ở 375 (VI/EN × S/T); ngăn kéo (Esc, lớp phủ, focus giữ và trả lại, khóa cuộn, đổi cỡ qua 768, Back); `aria-*` qua cây truy cập; `localStorage` còn đúng hai khóa; mở `/users` bằng VIEWER → "không có quyền" |
| M3 | Trang đại diện cho từng component: Tài khoản (Dialog, nút xóa), Nhật ký (DataTable, lọc, tìm), Vị thế và Dashboard (badge 5 mức), Danh mục (input, tab), Đăng nhập (input, thẻ) | tương phản từng cặp component; phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm vẫn đúng; focus ring thấy rõ; badge luôn có chữ |
| M4a, M4b | Mọi màn của nhóm ở ma trận đầy đủ | như M1 + số liệu trước/sau khớp API (Vị thế, Dashboard, Đề nghị mua), lưới Kế hoạch giao không mất ô khi đổi ngôn ngữ/chủ đề giữa chừng, không lỗi console; test lớp màu thô về 0 cho nhóm; QA tổng cuối M4b |
**Cách đo (đề xuất, JavaScript trong trình duyệt):** duyệt mọi phần tử có nút chữ, lấy `getComputedStyle` của màu chữ và màu nền (đi ngược cây tới nền không trong suốt), tính tỉ lệ WCAG, báo phần tử dưới 4,5 (chữ thường) hoặc 3 (chữ lớn, viền, biểu tượng); cuộn ngang bằng `document.documentElement.scrollWidth <= clientWidth`; số hàng Header bằng chiều cao phần tử và `getClientRects`. Mỗi mốc có một **subagent QA độc lập** (không sửa mã) như T2 → T4. Ảnh lưu `docs/playwright-mcp`. Phần chưa chạy ghi `NOT_RUN` kèm lý do.

## 6. Thứ tự và lịch (đề xuất, hạn đóng băng 09/11/2026)
| Ngày | Việc | Ghi chú |
|---|---|---|
| 03/11 | M0 (PR tài liệu này) duyệt, merge | Chủ dự án push (phiên con bị chặn push); phiên điều phối merge khi CI xanh theo lời duyệt |
| 03 → 04/11 | M1 | Chặn M2, M3, M4; không bắt đầu khi M0 chưa vào `dev`; cần file Roboto (9.1) |
| 04 → 05/11 | M2 | Cần logo (9.2); đo số mục menu trước khi sửa |
| 05 → 06/11 | M3 | |
| 06 → 08/11 | M4a và M4b song song (hai phiên, hai nhánh, **không chung file**), QA tổng cuối | Merge cái nào xong trước thì cái còn lại cập nhật `dev` (`sync_with_base_branch`) |
| 09/11 | Đệm, `docs/tien-do.md`, `verify-change` cuối | Đóng băng code |
Task deploy (`feat/b23-phuc-vu-giao-dien`, `docs/operations/deploy.md`) chạm `server/`, không chung file với M1 → M4; hạn deploy song song 19–21/11 (Q-019) nằm sau đóng băng.

## 7. Quy tắc cắt khi trễ (chủ dự án chốt 03/11/2026)
Cắt từ cuối: **M4 chỉ làm các màn dùng nhiều** (Vị thế, Dashboard, Kế hoạch giao, Đề nghị mua, Danh mục); màn còn lại ghi vào "việc nhỏ" ở `docs/tien-do.md` mục 3l và vẫn đúng màu thương hiệu nhờ thang `sky`/`slate` được ghi đè ở M1 (nên khi cắt thì **chưa xóa ghi đè**, và test lớp màu thô giữ danh sách miễn trừ còn lại có ghi lý do "hoãn sau 09/11"). **Không cắt test và QA.** Chủ dự án quyết định cắt, không tự cắt. Nếu M2 trễ, không cắt phần ngăn kéo/Header 1 hàng (đó là lý do đổi khung); thay vào đó cắt biểu tượng trang trí.

## 8. Rủi ro
| Rủi ro | Cách giảm |
|---|---|
| Ghi đè thang `sky`/`slate` làm cặp chữ/nền cũ (352 `dark:`) dưới ngưỡng | M1 đo toàn bộ trang, không bàn giao khi còn cặp dưới ngưỡng mà không ghi; chỉnh bậc của thang, không sửa từng file |
| Nút chính ở tối khi chưa có `primary` sáng (M1 → M3) | Chấp nhận trạng thái trung gian ở M1 (đã đo), M3 đổi nút sang vai trò |
| Header 375px 1 hàng không vừa | Mục 9.3; phương án dự phòng và hỏi chủ dự án |
| Hai PR M4 xung đột ở test hoặc `brand.css` | Khối miễn trừ chia theo nhóm; `brand.css` chỉ M1/M3 sửa, M4 không thêm màu; xóa ghi đè ở PR sau |
| Số đếm lệch (phiên điều phối 417/67/215/13/5 theo dòng; đếm lượt khớp bằng `rg` ra 436 `slate-`, 71 `sky-`, 14 bo lớn, 6 `shadow`) | Cùng nguồn gốc, khác cách đếm; M1 ghi số đầu ngày làm khởi điểm cho danh sách miễn trừ, từ đó chỉ giảm |
| Font hoặc logo thiếu/không rõ giấy phép | Mục 9.1, 9.2: dừng phần đó, báo chủ dự án; không tải từ nguồn không rõ |
| Hồi quy i18n hoặc hai khóa `localStorage` | Test hiện có phải xanh ở mọi mốc; sidebar không lưu trạng thái; chữ mới có `vi` và `en` |
| Thời gian (4 mốc trong 6 ngày, mỗi mốc cần duyệt) | Lịch mục 6; quy tắc cắt mục 7; chủ dự án duyệt nhanh và push ngay |

## 9. Điểm mơ hồ chủ dự án nên đọc lại ở PR của M0
1. **File Roboto.** Chưa có woff2 trong repo. Phương án A: chủ dự án đặt sẵn `Roboto-400/500/700` định dạng woff2, có tập tiếng Việt, vào `client/public/fonts/`. Phương án B: chủ dự án duyệt **một lệnh tải** từ nguồn chính thức (ví dụ lấy gói `@fontsource/roboto` bằng `npm pack` vào thư mục tạm, chỉ chép file woff2 `latin`, `latin-ext`, `vietnamese` ở 400/500/700 và file `LICENSE`; **không** `npm install` vào `client/`, không đổi `package.json`). Chưa có file hợp lệ thì M1 dùng `system-ui` làm dự phòng.
2. **Logo.** Hiện chỉ có hai ảnh webp. Nếu có SVG hoặc PNG nền trong suốt thì gửi; nếu không, M2 dùng webp (có thể mờ khi phóng). Tên file dự kiến `client/public/brand/logo-lhu.*`; kích thước và ô nền trắng ở chế độ tối do M2 đề xuất. Quyền dùng logo khi public vẫn là việc rà sau khi nộp.
3. **Header 1 hàng ở 375px** cần chỗ cho nút menu, logo, cụm VI/EN + sáng/tối, tài khoản. Nếu không vừa, đề xuất đưa cụm VI/EN + sáng/tối vào menu tài khoản ở < 768px (đổi phần "cụm ở Header" của `AC-ALL-05.6`). Muốn giữ cụm ngoài Header thì phải rút logo về bản dọc/biểu tượng. Chưa chốt.
4. **Nhóm có tiêu đề trong sidebar** (Theo dõi, Kế hoạch, Dữ liệu, Quản trị như `navItems.ts` bản FE) hay danh sách phẳng 12 mục? Mặc định: có nhóm, nhóm rỗng tự ẩn, nhãn nhóm song ngữ. Muốn phẳng thì bỏ nhóm.
5. **Biểu tượng sidebar:** SVG tự viết (mặc định, không thêm thư viện) hay cài `lucide-react` (có trong danh sách duyệt mục 18, nhưng chưa cài ở `client/package.json`; bản FE dùng). Cài là thêm dependency nên cần chủ dự án duyệt riêng.
6. **Màu trung tính phụ** (chữ phụ, nền phụ, viền) và sắc hover/active của nút chính: chủ dự án chỉ chốt ba màu, nền, chữ; các giá trị này do agent đề xuất bằng `color-mix` từ màu đã chốt (M13 mục 3, đã tính tương phản). M1 sẽ trình để duyệt.
7. **Màu ngữ nghĩa ngoài 5 mức** (lỗi, cảnh báo, thành công, thông tin: nút xóa, `ALERT_*`): mặc định giữ đỏ/vàng/xanh lá/xanh dương ngữ nghĩa như hiện tại, chuyển thành token `danger`, `warning`, `success`, `info` ở khối ngữ nghĩa; không dùng màu thương hiệu. Chủ dự án đã chốt riêng badge mức cảnh báo (mục 3, 9.12); thông báo lỗi/cảnh báo/thành công chưa nêu, đây là đề xuất.
8. **Bóng cho phần tử nổi** (hộp thoại, danh sách thả xuống): "không bóng nặng" cho phép một bóng nhẹ; mặc định agent chọn **viền `line-strong` + lớp phủ, không bóng**, `--shadow-float` chỉ thêm nếu chủ dự án muốn.
9. **Chấm tròn / avatar:** nút tài khoản hiện bo tròn (`rounded-full`). Mặc định chuyển thành vuông 4px; chỉ chấm tròn trạng thái giữ ngoại lệ.
10. **Cỡ điểm gãy:** sidebar mở rộng từ 1024px, chỉ biểu tượng 768–1023px, ngăn kéo dưới 768px (đặc tả 9 đã nêu ba trạng thái, ngưỡng cụ thể do agent đề xuất).
11. **Trang "Tài khoản của tôi" (`/home`)** nằm cuối menu và luôn hiện; giữ vị trí hay đưa lên đầu? Mặc định giữ nguyên thứ tự `MENU` hiện tại.
12. **Mapping badge mức cảnh báo** (mặc định do chủ dự án nêu: CRITICAL đỏ, WARNING vàng, BALANCED xanh, NO_DEMAND xám, OVERSTOCK xanh kiểu viền + biểu tượng riêng): chủ dự án duyệt lại bằng ảnh ở **M3** (năm mức × Sáng/Tối); biểu tượng cụ thể mỗi mức do M3 đề xuất. Rủi ro đã biết: đỏ vừa là CRITICAL vừa là `accent` của sidebar, nên `accent` ngoài badge không tô nền nút hành động (đã thành `AC-ALL-06.10`). Đổi quy ước sau này chỉ sửa các dòng `level-*` trong `brand.css`.
13. Mermaid `UF-16` chưa chạy `mermaid.parse` (`NOT_RUN`, CI không kiểm).

## 10. Việc ngoài kế hoạch (ghi lại, không làm)
Thêm ngôn ngữ; lưu độ rộng/trạng thái sidebar ở trình duyệt hay server; ảnh nền, hoạt ảnh, gradient; chế độ tương phản cao riêng; thay đổi bố cục nghiệp vụ của từng màn hình; dịch lỗi server; sửa bản FE hoặc `Premix_GE`; các việc nhỏ từ QA T4 chưa có PR (xem `docs/lich-su/tien-do-lich-su.md` mục 3z4): làm khi tình cờ chạm đúng file ở M4, không mở rộng phạm vi.
