# M13 — `giao-dien-thuong-hieu` (nhận diện ĐH Lạc Hồng, giao diện phẳng, khung sidebar; chỉ phía client)

Gói module v1.0 (03/11/2026). Phần nội dung do chủ dự án chốt 03/11/2026 (Q-060, yêu cầu ở `docs/tien-do.md` mục 3z5) nên ghi `CONFIRMED`; **các chi tiết thiết kế ở mục 3 (tên file, tên biến, tên hàm, tỉ lệ pha màu của màu trung tính phụ) là đề xuất của agent, chủ dự án duyệt khi duyệt PR này** và từng mốc. Chưa code. Module này **không có thư mục ở `server/`**: không controller, service, repository, stored procedure, schema, API mới. Nguồn: đặc tả mục 9 và 11, Q-060, `docs/plans/TASK-UI-BRAND-plan.md`. Cùng loại với M12: module cắt ngang của `client/src/` (Phụ lục E.0: giao diện gọi API qua `/api/v1`, không có lớp 2, 3). M13 **không thay đổi** cơ chế của M12 (VI/EN, lớp `dark`, `theme-init.js`, hai khóa `localStorage`); chỉ đổi cái nhìn và cách điều hướng.

## 1. Story và AC
`US-ALL-06` (nhận diện thương hiệu và giao diện phẳng): `AC-ALL-06.1 → .13` (13 AC). `US-ALL-07` (khung điều hướng sidebar và header): `AC-ALL-07.1 → .12` (12 AC). Cả hai `CHƯA LÀM`. Không có BR (đặc tả mục 9, 11). Truy vết test: `TRUY-VET-AC.md` mục 3d.

## 2. Flow
`UF-16` (`docs/flows/USER-FLOWS.md` mục 12): điều hướng bằng sidebar và ngăn kéo. `UF-15` (đổi ngôn ngữ, sáng/tối) không đổi.

## 3. I-P-O (chức năng phía client, không có mã HTTP)
Không gọi API; cột Output nêu kết quả quan sát được. "Dự kiến" = tên đề xuất, mốc M1 → M4 có thể đổi tên nếu ghi lại ở bàn giao.

| Chức năng | Input | Processing | Output |
|---|---|---|---|
| **Tầng gốc** (`client/src/theme/brand.css`, khối 1; **file duy nhất chứa mã màu**) | Sáu màu thương hiệu và bốn màu trung tính gốc do chủ dự án chốt | Khai báo CSS variables ở `:root`: sáng `--brand-red #8D1D41`, `--brand-yellow #DFB240`, `--brand-blue #274F9D`; tối `--brand-red-dark #E5738F`, `--brand-yellow-dark #DFB240`, `--brand-blue-dark #8FAEEA`; trung tính `--paper #FFFFFF`, `--paper-dark #101826`, `--ink #1E2A3F`, `--ink-dark #E6EBF5`. Tất cả màu đặc; không gradient; không đen thuần | Nguồn màu duy nhất; đổi ba màu thương hiệu chỉ sửa ở đây; AC-ALL-06.1, .3 |
| **Tầng vai trò** (`brand.css`, khối 2) | Tầng gốc | `:root` đặt vai trò theo chủ đề sáng, `:root.dark` đặt lại theo chủ đề tối (cùng lớp `dark` đang có, `@custom-variant dark` ở `index.css` giữ nguyên). Mỗi vai trò chỉ là `var(--…)`: `--primary` = xanh (nút chính, liên kết, focus ring), `--primary-fg` = `paper` (sáng) / `paper-dark` (tối), `--accent` = đỏ (thanh nhận diện, mục sidebar đang chọn), `--accent-fg` tương tự, `--highlight` = vàng (**chỉ** nền nhấn/dòng chọn), `--highlight-fg` = `ink`, `--surface` = `paper`/`paper-dark`, `--fg` = `ink`/`ink-dark`. Đổi vai chỉ sửa một dòng, ví dụ `--primary: var(--brand-red)` | Các tên vai trò mà component và trang dùng; AC-ALL-06.2, .8 |
| **Màu trung tính phụ** (`brand.css`, khối 2, **đề xuất**) | `--ink`, `--paper` và bản tối | Không thêm mã màu mới: pha bằng `color-mix(in srgb, var(--ink) X%, var(--paper))`. Đề xuất (đã tính 03/11/2026): `--fg-muted` = 70% ink (chữ phụ; 5,44:1 trên nền trắng, tối 70% ink-dark: 7,80:1), `--line-strong` = 55% (viền ô nhập, biểu tượng; sáng 3,48:1, tối 5,27:1), `--line` = 15% (đường kẻ trang trí), `--surface-muted` = 4% ink (nền hàng so le, vùng nhạt; sáng), `--overlay` (lớp phủ ngăn kéo, từ `--paper-dark`, mờ). M1 tính lại bằng test và đưa chủ dự án duyệt | `fg-muted`, `line`, `line-strong`, `surface-muted`, `overlay`; AC-ALL-06.7 |
| **Tầng ngữ nghĩa** (`brand.css`, khối 3, **không** trỏ về `--brand-*`) | Bộ màu mức theo đặc tả mục 9 | CRITICAL đỏ, WARNING vàng (sắc ngữ nghĩa riêng, khác vàng thương hiệu), BALANCED xanh lá, OVERSTOCK tím, NO_DEMAND xám (mỗi mức một cặp nền nhạt + chữ đậm, hai chủ đề); thêm `--danger`, `--warning`, `--success`, `--info` (và bản `-soft`, `-fg`) để thay 215 chỗ màu trạng thái hiện có (`ALERT_ERROR`, `ALERT_WARN`, `ALERT_OK`, nút xóa…). Đổi màu thương hiệu **không** đổi khối này | Badge mức luôn kèm chữ; AC-ALL-06.10 |
| **Cầu nối Tailwind 4** (`brand.css`, khối 4 `@theme inline`; `index.css` chỉ `@import './theme/brand.css'`) | Tên vai trò | `@theme inline { --color-primary: var(--primary); … }` để có `bg-primary`, `text-fg`, `border-line`, `ring-primary`…; `--radius-*` = 4px (`rounded` = `var(--radius)`); **không có `tailwind.config.js`** (Tailwind 4 cấu hình bằng CSS). Giai đoạn chuyển tiếp (M1 → M4): **ghi đè thang màu `sky` và `slate`** bằng `@theme` (các bậc 50 → 950 pha từ `--brand-blue` và `--ink`/`--paper`) để 417 + 67 chỗ cũ đổi theo màu mới mà không sửa từng file; M3, M4 dọn dần sang tên vai trò; xong M4 xóa phần ghi đè | Tên lớp theo vai trò; AC-ALL-06.4, .11 |
| **Font Roboto** (`client/public/fonts/*.woff2`, `@font-face` trong `brand.css` hoặc `client/src/theme/fonts.css`, `font-family` đặt ở `@theme`) | File font Roboto tự lưu (bản tối thiểu 400 và 700, thêm 500 nếu dùng; tập ký tự có Latin, Latin mở rộng và tiếng Việt) | `@font-face` với `src: url('/fonts/…woff2') format('woff2')`, `font-display: swap`; `--font-sans: 'Roboto', system-ui, sans-serif`; **không** `@import` từ Google, **không** thêm npm. Nguồn file và giấy phép (Apache-2.0) ghi trong `client/public/fonts/README.md`. **Nếu không có file hợp lệ thì M1 dừng phần font và hỏi chủ dự án** (xem kế hoạch mục 9) | Chữ Roboto, đủ dấu tiếng Việt; AC-ALL-06.6 |
| **Phẳng** (`brand.css`; test tĩnh) | Lớp Tailwind trong `client/src/**` | `--radius` 4px; bóng: tắt mặc định, chỉ một bóng nhẹ cho phần tử nổi qua token (`--shadow-float`); thay 13 chỗ bo lớn (`rounded-lg|xl|full`) và 5 chỗ bóng; ngoại lệ có lý do (chấm tròn trạng thái) ghi trong danh sách của test | Giao diện phẳng; AC-ALL-06.5 |
| **Logo** (`client/public/brand/logo-lhu.*`, `client/src/layout/BrandLogo.tsx` dự kiến, khóa `alt` ở `i18n/messages/layout.ts` và `auth.ts`) | Ảnh logo do chủ dự án gửi (hiện chỉ có hai ảnh webp: bản ngang, bản dọc; **nhận file gốc SVG hoặc PNG nền trong suốt nếu có**) | Một thành phần `BrandLogo` bọc ảnh trong ô nền `paper` (trắng) cho cả hai chủ đề, `alt` theo `t`, `width`/`height` khai báo, bản ngang ở ≥ 768px, bản dọc hoặc thu nhỏ ở màn hẹp. **M0 không chép ảnh vào repo; M2 làm.** Quyền dùng logo trường: rà trước khi public (tien-do mục 3, "Khi chuyển public") | Logo ở Header và Đăng nhập; AC-ALL-06.9 |
| **Menu theo quyền** (`client/src/layout/menu.ts` dự kiến, hàm thuần tách khỏi `AppLayout.tsx`) | `MENU` (12 mục, mã `*.view`), `user` | `visibleMenu(items, can)` lọc theo quyền, giữ thứ tự; nhóm có tiêu đề (đề xuất, như `navItems.ts` của FE: Theo dõi, Kế hoạch, Dữ liệu, Quản trị, nhóm rỗng tự ẩn) hoặc danh sách phẳng; **không thêm mã quyền**, không đổi `RouteGuards` | Danh sách mục đúng vai trò, test được không cần DOM; AC-ALL-07.1, .9 |
| **Sidebar** (`client/src/layout/Sidebar.tsx`, `navIcons.tsx` dự kiến) | Danh sách mục, đường dẫn hiện tại, độ rộng màn hình | `<nav aria-label>`; ba trạng thái theo độ rộng (≥ 1024 mở rộng, 768–1023 chỉ biểu tượng, < 768 ẩn → ngăn kéo); nút thu gọn/mở rộng chỉ lưu trong React state (**không** `localStorage`, khác bản FE vốn lưu độ rộng); biểu tượng là SVG tự viết (`aria-hidden`) vì `lucide-react` tuy có trong danh sách duyệt (mục 18) nhưng **chưa cài** ở `client/package.json`, và M13 không thêm thư viện; mục đang chọn `aria-current="page"`, dấu `accent` cạnh mục | Điều hướng theo quyền; AC-ALL-07.1, .3, .4, .7, .8, .11 |
| **Ngăn kéo** (`Sidebar.tsx` hoặc `Drawer.tsx` trong `layout/`) | Nút menu ở Header, `matchMedia('(min-width: 768px)')` | Mở: lớp phủ `overlay`, khóa cuộn trang (`overflow: hidden` trên `<body>`, gỡ khi đóng hoặc khi component gỡ), chuyển focus vào ngăn kéo và giữ Tab trong ngăn kéo; đóng bằng Esc, lớp phủ, nút đóng, chọn mục, đổi cỡ qua 768px, Back; trả focus về nút menu. Chỉ dùng API trình duyệt có sẵn, không thêm thư viện | Điều hướng ở 375px; AC-ALL-07.5, .12 |
| **Header** (`AppLayout.tsx` sửa; `UtilityCluster.tsx` giữ) | `user`, ngôn ngữ, chủ đề | Nền `paper`, thanh nhận diện `accent` ở mép dưới hoặc trên, logo, tên hệ thống, nút menu (< 768px), tên người dùng/vai trò, `UtilityCluster` (VI/EN + sáng/tối), Đổi mật khẩu, Đăng xuất; ở < 768px **đúng một hàng**, "Đổi mật khẩu/Đăng xuất" vào menu tài khoản (giữ ý của menu tài khoản hiện có) | Header 1 hàng ở 375px; AC-ALL-07.2, .6, .10 |
| **Component** (`client/src/ui/styles.ts`, `DataTable.tsx`, `Dialog.tsx`, thêm `ui/LevelBadge.tsx`, `ui/Card.tsx` nếu cần) | Tên vai trò | Viết lại các hằng lớp `INPUT`, `BUTTON`, `BUTTON_PRIMARY`, `BUTTON_DANGER`, `CARD`, `ALERT_*` sang tên vai trò; `DataTable` (phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm giữ nguyên hành vi), `Dialog` (viền, không bóng nặng, lớp phủ `overlay`), badge mức cảnh báo tách thành `ui/LevelBadge.tsx` theo khối ngữ nghĩa | Bộ component thống nhất; AC-ALL-06.4, .5, .10 |
| **Áp dụng vào trang** (M4: hai PR) | Mọi thư mục màn hình | Thay lớp màu thô còn lại bằng tên vai trò, bỏ bo lớn/bóng, `positionUi.tsx` dùng `LevelBadge`; dọn ghi đè `sky`/`slate`; đo tương phản toàn ma trận; chốt danh sách miễn trừ về 0 | Toàn ứng dụng theo thương hiệu; AC-ALL-06.4, .7, .12, .13 |
| **Chốt chặn tĩnh** (test ở `server/tests/unit/`) | `client/src/**`, `index.html`, `public/**` | (a) mã màu cố định chỉ ở `brand.css` (bộ lọc tự kiểm); (b) lớp màu thô: danh sách miễn trừ chỉ giảm, về 0 ở cuối M4; (c) phẳng: không gradient, bóng nặng, bo lớn ngoài ngoại lệ; (d) tương phản các cặp vai trò hai chủ đề; (e) font tự lưu, không URL ngoài; (f) không `tailwind.config.*`, còn `@custom-variant dark`; (g) `clientTokenStorage` giữ nguyên (đúng hai khóa) | Test đỏ nếu vi phạm |

Ngoài phạm vi (ghi để không làm nhầm): đổi nghiệp vụ, hành vi màn hình, API, quyền, SP, schema; thêm ngôn ngữ; lưu độ rộng hay trạng thái sidebar (sẽ cần khóa `localStorage` thứ ba, bị `AC-ALL-04.7` cấm); thêm thư viện (Ant Design, UI kit, `lucide-react`, font từ npm hay Google); sửa bản FE hoặc `Premix_GE`; gradient, ảnh nền, hoạt ảnh nặng. Logo chỉ dùng hai ảnh hiện có cho đến khi chủ dự án gửi bản gốc.

## 4. SP và migration
**Không có.** Không stored procedure, không bảng, không cột, không migration, không đổi `database/baseline.json`. (`.agent/rules.md` mục Dữ liệu: mọi thao tác dữ liệu qua SP; module này không thao tác dữ liệu.)

## 5. Quyền và phạm vi nhà máy
**Không mã quyền mới, không chạm ma trận quyền** (`docs/domain/roles-permissions.md` giữ nguyên 4 vai trò, số mã không đổi). Mục sidebar dùng đúng mã `*.view` đã có ở `MENU`; ẩn mục chỉ để tiện, quyền thật kiểm ở server và `RouteGuards`. Không phạm vi nhà máy. Màu, font, logo là hiển thị, không ảnh hưởng quyền.

## 6. Danh sách (GV-08)
Không có danh sách mới. **Mọi list hiện có** (tài khoản, vai trò, nhật ký, vị thế, đề nghị mua, danh mục, điều chuyển…) giữ nguyên phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm kiếm; M3 và M4 chỉ đổi cách trình bày (token màu, bo 4px, viền), không đổi hành vi hay dữ liệu. Kiểm lại từng list ở bước trình duyệt thật (AC-ALL-06.12).

## 7. Audit (GV-09)
Không ghi nhật ký: không đổi dữ liệu nghiệp vụ, không gọi API. Giữ nguyên các dòng nhật ký hiện có.

## 8. Swagger (GV-12)
Không có endpoint mới, không sửa endpoint. `/api/v1` và gói phản hồi `{ success, message, data, meta }` giữ nguyên.

## 9. Test phải có
Quy ước chung như M12: client không có bộ chạy test riêng; test logic và test tĩnh đặt ở `server/tests/unit/` (đọc file nguồn bằng `node:fs`, import `.ts` thuần như `unit/sessionRefresh.test.ts`). Tên ca test chứa mã AC (D4). Tên file là đề xuất.
- `unit/uiBrandTokens.test.ts`: đủ 6 giá trị gốc và 4 trung tính đúng số; vai trò chỉ là `var(--…)`; mã màu cố định (hex, `rgb(`, `hsl(`, `oklch(`, tên màu) chỉ ở `brand.css`, kèm tự kiểm bộ lọc; lớp màu thô với danh sách miễn trừ chỉ giảm; không `tailwind.config.*`, còn `@custom-variant dark` (AC-ALL-06.1, .2, .3, .4, .11).
- `unit/uiBrandContrast.test.ts`: hàm tính tỉ lệ WCAG (đáp án tính tay: đỏ/trắng 8,81; xanh/trắng 7,80; vàng/trắng 1,98; `#1E2A3F`/vàng 7,26; tối 6,08 / 8,96 / 7,97; trắng/`#8FAEEA` 2,23) và duyệt mọi cặp vai trò và mức cảnh báo ở hai chủ đề (AC-ALL-06.7, .8, .10).
- `unit/uiFlatStyle.test.ts`: không gradient, bóng nặng, bo lớn ngoài danh sách ngoại lệ có lý do; `--radius` 4px (AC-ALL-06.5).
- `unit/uiBrandAssets.test.ts`: file woff2 có thật, `@font-face` cùng nguồn, không URL ngoài, `README.md` ở `client/public/fonts/`; logo có thật; khóa `alt` đủ `vi` và `en` (AC-ALL-06.6, .9).
- `unit/uiShellMenu.test.ts`: `visibleMenu` cho bốn vai trò ra đúng số mục và thứ tự (đáp án đo trước khi sửa), không thêm mã quyền (AC-ALL-07.1, .9).
- `unit/clientTokenStorage.test.ts`, `unit/noHardcodedVietnamese.test.ts`, `unit/i18nMessages.test.ts`, `unit/themeStorage.test.ts`: **giữ nguyên, phải xanh** ở mọi mốc (AC-ALL-06.12, AC-ALL-07.10).
- Giao diện (Playwright MCP hoặc trình duyệt tích hợp; ảnh `docs/playwright-mcp`): ma trận trang × {VI, EN} × {Sáng, Tối} × {375×812, 768×1024, 1280×800}; đo `scrollWidth ≤ clientWidth`; script đo tương phản `getComputedStyle` cho mọi phần tử chữ; đổi `--brand-blue` và `--primary` trong trình duyệt để kiểm AC-ALL-06.2; bàn phím và cây truy cập cho sidebar. Phạm vi từng mốc ở kế hoạch mục 5.
- Không có test API, không test CSDL (không SP). `npm test` ở `server/`, `tsc -b` + `vite build` ở `client/` phải xanh ở từng mốc.

## 10. Phụ thuộc
Không phụ thuộc module `server/`; không module nào phụ thuộc M13 ở mức `import` mã server. **Phụ thuộc M12:** dùng nguyên `useI18n()`/`fmt`, `theme/` (lớp `dark`, `theme-init.js`), hai khóa `localStorage`, các test của M12. **Thứ tự bắt buộc: M0 (tài liệu này) merge vào `dev` → M1 (token, font) → M2 (khung) → M3 (component) → M4 (trang, hai PR). Mỗi mốc chủ dự án duyệt rồi mới sang mốc sau** (tien-do mục 3z5). M2 phụ thuộc token của M1; M3 phụ thuộc M1; M4 phụ thuộc M1 + M3. M2 và M3 không chung file nên về lý thuyết chạy song song được, nhưng chủ dự án chốt làm tuần tự.

### Khu vực file sẽ chạm theo mốc
| Mốc | Nhánh | Chạm |
|---|---|---|
| M1 token + font | `feat/b24-ui-token` | `client/src/theme/brand.css` (mới), `client/src/index.css` (`@import`, giữ `@custom-variant dark`; gỡ quy tắc `.text-slate-400` tạm thời nếu thang `slate` mới đã đủ tương phản), `client/public/fonts/` (woff2 + `README.md`), `client/index.html` (nếu cần `preload` font cùng nguồn), `server/tests/unit/` (`uiBrandTokens`, `uiBrandContrast`, `uiFlatStyle`, `uiBrandAssets`: khung và danh sách miễn trừ khởi đầu). **Không sửa** component hay trang |
| M2 khung | `feat/b25-ui-khung` | `client/src/layout/` (`AppLayout.tsx`, `Sidebar.tsx`, `menu.ts`, `navIcons.tsx`, `BrandLogo.tsx`, `UtilityCluster.tsx`), `client/src/auth/LoginPage.tsx` (logo, nền), `client/public/brand/` (logo), `client/src/i18n/messages/layout.ts` + `auth.ts` (nhãn, `alt`, tiêu đề nhóm), test `uiShellMenu` |
| M3 component | `feat/b26-ui-component` | `client/src/ui/` (`styles.ts`, `DataTable.tsx`, `Dialog.tsx`, `LevelBadge.tsx` mới), `client/src/theme/brand.css` (khối ngữ nghĩa nếu M1 chưa đủ), `client/src/auth/ChangePasswordDialog.tsx` (nếu cần theo Dialog). **Không sửa** thư mục màn hình |
| M4a nhóm vị thế | `feat/b27-ui-trang-vi-the` | `dashboard/`, `position/`, `delivery-plans/`, `purchase-requests/`; khối miễn trừ "vị thế" của test lớp màu thô về 0 |
| M4b nhóm quản trị | `feat/b28-ui-trang-quan-tri` | `catalog/`, `imports/`, `blocks/`, `transfers/`, `users/`, `roles/`, `audit/`, `data-freshness/`, `home/`, `health/`, `auth/` còn lại; xóa ghi đè `sky`/`slate`; khối miễn trừ "quản trị" về 0 |

Số chỗ cần dọn (đo 03/11/2026, phiên điều phối; đếm lại theo lượt khớp bằng `rg` ở đầu M1 sẽ lệch nhẹ): 417 `slate-`, 67 `sky-`, 215 màu trạng thái (`red|amber|emerald|violet…`), 13 bo lớn, 5 bóng, 0 gradient, 0 mã màu cố định. Trong đó nặng nhất: `imports/` (80 `slate-`), `position/` (66 `slate-`, 20 `sky-`), `catalog/` (42), `roles/` (30), `purchase-requests/` (28), `ui/` (25), `layout/` (22).

### Thứ tự kiểm (mỗi mốc, trước khi bàn giao)
1. `tsc -b` và `vite build` trong `client/`.
2. `cd server && npm run build && npm test`: gồm các test `ui*` của M13 và `noHardcodedVietnamese`, `i18nMessages`, `clientTokenStorage`, `themeStorage`.
3. Trình duyệt thật theo ma trận của mốc (kế hoạch mục 5): VI rồi EN, Sáng rồi Tối, 375/768/1280; đo tương phản và cuộn ngang bằng JavaScript; không lỗi console; ảnh vào `docs/playwright-mcp`.
4. Đếm danh sách miễn trừ: giảm so với mốc trước (về 0 ở cuối M4).
5. `verify-change`, ghi `NOT_RUN` kèm lý do cho phần chưa chạy được; chủ dự án duyệt rồi mới sang mốc sau.

### Rủi ro chính
| Rủi ro | Cách giảm |
|---|---|
| Ghi đè thang `sky`/`slate` ở M1 làm đổi tương phản các cặp `dark:` đang có (352 chỗ `dark:`) | M1 chạy script đo toàn bộ trang trước khi bàn giao; chấp nhận trạng thái trung gian nhưng không để cặp nào dưới ngưỡng; ghi cặp còn lỗi vào danh sách việc của M3/M4 |
| Nút chính `bg-sky-600 text-white` ở chế độ tối thành xanh đậm trên nền tối (thiếu `primary` sáng) | Chuyển nút sang `bg-primary text-primary-fg` ở M3 (tối: nền `#8FAEEA`, chữ `#101826`); M1 chỉ khai báo vai trò |
| Header 375px 1 hàng không đủ chỗ cho logo + nút menu + cụm VI/EN + sáng/tối + tài khoản | M2 đo; nếu không vừa, đưa cụm VI/EN + sáng/tối vào menu tài khoản ở < 768px và **hỏi chủ dự án** (đổi `AC-ALL-05.6` phần "cụm ở Header"); không tự đổi |
| Hai PR M4 sửa chung test/danh sách miễn trừ | Chia khối "vị thế" và "quản trị" cách nhau trong danh sách; mỗi PR chỉ sửa thư mục của mình |
| Font không có file hợp lệ hoặc giấy phép chưa rõ | Dừng phần font, báo chủ dự án cung cấp; tạm dùng `system-ui` (vẫn đạt AC khác) |
| Logo chỉ có webp, có thể mờ khi phóng, quyền dùng chưa rà | Dùng đúng kích thước gốc, nhận bản SVG/PNG trong suốt; ghi quyền logo vào danh sách rà trước khi public |
