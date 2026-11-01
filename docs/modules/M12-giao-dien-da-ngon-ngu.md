# M12 — `giao-dien-da-ngon-ngu` (giao diện VI/EN và sáng/tối; chỉ phía client)

Gói module v1.0 (01/11/2026). Phần nội dung do chủ dự án chốt 01/11/2026 (Q-059) nên ghi `CONFIRMED`; **các chi tiết thiết kế dự kiến ở mục 3 (tên file, tên hàm) là đề xuất của agent, chủ dự án duyệt khi duyệt PR này**. Chưa code. Module này **không có thư mục ở `server/`**: không controller, service, repository, stored procedure, schema, API mới. Nguồn: đặc tả mục 9 và 11, Q-059, `docs/plans/TASK-I18N-plan.md`. Các Gói M01 → M11 là module nghiệp vụ theo `server/src/modules/`; M12 là module cắt ngang của `client/src/` (Phụ lục E.0: giao diện gọi API qua `/api/v1`, không có lớp 2, 3).

## 1. Story và AC
`US-ALL-04` (đổi ngôn ngữ VI/EN): `AC-ALL-04.1 → .8`. `US-ALL-05` (sáng/tối): `AC-ALL-05.1 → .7`. Cả hai `CHƯA LÀM`. Không có BR (đặc tả mục 9, 11). Truy vết test: `TRUY-VET-AC.md` mục 3c.

## 2. Flow
`UF-15` (`docs/flows/USER-FLOWS.md` mục 11).

## 3. I-P-O (chức năng phía client, không có mã HTTP)
Không gọi API; cột Output nêu kết quả quan sát được. "Dự kiến" = tên đề xuất, T1 → T4 có thể đổi tên nếu ghi lại ở bàn giao.

| Chức năng | Input | Processing | Output |
|---|---|---|---|
| Chọn và nhớ ngôn ngữ (`client/src/i18n/storage.ts`, hàm thuần nhận kho lưu làm tham số) | Giá trị `premixtrack_language` đọc từ `localStorage` (có thể không có, hỏng, hoặc đọc ném lỗi) | Chỉ nhận `vi` hoặc `en`, còn lại → `vi`; ghi lỗi thì bỏ qua, giữ lựa chọn trong bộ nhớ phiên | Ngôn ngữ hiện hành; AC-ALL-04.1, .3, .8 |
| Cung cấp chữ (`I18nProvider`, hook `useI18n()` trả `{ language, setLanguage, t, fmt }`) | Ngôn ngữ hiện hành | Context React; đổi ngôn ngữ cập nhật mọi màn hình, `document.documentElement.lang`, `document.title`; mặc định `vi` | Chữ đúng ngôn ngữ ở mọi màn hình không tải lại trang; AC-ALL-04.2 |
| Từ điển có kiểu (`client/src/i18n/messages/<module>.ts`, gộp ở `client/src/i18n/index.ts`) | Khóa chữ theo module: dùng chung, đăng nhập, khung, bảng điều khiển, vị thế, kế hoạch giao, đề nghị mua, danh mục, nạp dữ liệu, tồn bị khóa, điều chuyển, tài khoản, phân quyền, nhật ký, dữ liệu cũ, trang chủ, health | Mỗi file xuất đối tượng `vi` và `en` **cùng bộ khóa**; kiểu của `en` suy từ `vi` nên thiếu khóa thì `tsc -b` báo lỗi; chữ có tham số (số dòng, tên) là hàm nhận tham số, không nối chuỗi ở màn hình. **Không** react-i18next, không thư viện nào thêm (Q-059) | Một đối tượng `t` gộp; AC-ALL-04.6 |
| Định dạng (`client/src/i18n/format.ts`, qua `fmt`) | Số, ngày giờ ISO, múi giờ lấy từ `user.timeZone` (đã có ở `authApi.ts`, giá trị `APP_TIMEZONE`) | Số: một quy ước `1,234.5` (en-US) cho cả VI và EN, kèm hàm theo số lẻ tối đa (kg, tấn, DOI); ngày giờ: một kiểu `dd/MM/yyyy HH:mm` cho cả hai ngôn ngữ theo múi giờ truyền vào, **không đọc múi giờ máy, không viết cứng `Asia/Ho_Chi_Minh`**; thiếu giá trị → `—` | Chuỗi hiển thị; thay hết `toLocale…('vi-VN')` ở audit, catalog, dashboard, position và các `Intl.NumberFormat('en-US')` rời rạc; AC-ALL-04.5 |
| Chọn và nhớ chủ đề (`client/src/theme/themeStorage.ts`, hàm thuần) | Giá trị `premixtrack_theme`; `matchMedia('(prefers-color-scheme: dark)')` | Chỉ nhận `system`, `light`, `dark`, còn lại → `system`; `system` quyết định theo `matchMedia` và theo dõi thay đổi của hệ điều hành | Chủ đề hiệu lực (`light` hoặc `dark`); AC-ALL-05.1, .3, .4 |
| Áp chủ đề (`ThemeProvider`, `client/src/index.css`) | Chủ đề hiệu lực | Đặt hoặc bỏ lớp `dark` và `color-scheme` trên `<html>`; **Tailwind 4 mặc định chỉ có biến thể `dark:` theo media query**, nên thêm một dòng `@custom-variant dark (&:where(.dark, .dark *));` để 240 chỗ `dark:` hiện có chạy theo lớp, không phải sửa từng màn hình | Giao diện sáng hoặc tối đồng bộ mọi màn hình; AC-ALL-05.2 |
| Áp chủ đề sớm chống nháy (`client/public/theme-init.js`, nạp bằng `<script src>` trong `client/index.html`) | `localStorage` khóa `premixtrack_theme`, `matchMedia` | Đọc khóa, đặt lớp `dark` trước khi React vẽ; **file riêng, không viết trong thẻ script** vì `helmet()` mặc định cấm script nội tuyến (`script-src 'self'`) nếu sau này server hoặc proxy phục vụ giao diện (Q-058); hằng khóa trùng với `theme/` và có test so | Không nháy chủ đề sai lúc F5; AC-ALL-05.3 |
| Cụm nút tiện ích (`client/src/layout/` và `client/src/auth/LoginPage.tsx`) | Ngôn ngữ, chủ đề hiện hành | Một cụm nhỏ gồm nút VI/EN và nút sáng/tối ba trạng thái, đặt ở Header (`AppLayout.tsx`) và góc trên màn Đăng nhập; có `aria-label` theo ngôn ngữ; ở 375px menu hiện xuống 4 hàng thì **T4 sửa** để Header ≤ 2 hàng, không cuộn ngang | Nút đổi được; AC-ALL-04.2, AC-ALL-05.2, .6 |
| Chốt chặn tĩnh (test ở `server/tests/unit/`) | Mã nguồn `client/src/`, `client/index.html`, `client/public/` | (a) `clientTokenStorage.test.ts` nới có điều kiện: `localStorage` chỉ trong `client/src/i18n/`, `client/src/theme/` và file áp chủ đề sớm, **đúng hai khóa** `premixtrack_language`, `premixtrack_theme`; vẫn cấm `sessionStorage`, `document.cookie`, `indexedDB`, `caches.open` toàn bộ; (b) quét `.tsx` ngoài `client/src/i18n/`: đếm chuỗi có dấu tiếng Việt, so với danh sách miễn trừ (chú thích, tên riêng ghi lý do) **chỉ được giảm, về 0 khi xong** | Test đỏ nếu vi phạm; AC-ALL-04.6, .7, AC-ALL-05.5 |

Ngoài phạm vi (ghi để không làm nhầm): dịch thông báo lỗi do server trả (tiếng Việt, giữ nguyên) và dữ liệu danh mục (tên nhà máy, nguyên liệu, NCC, nhóm, tên và mô tả vai trò, nội dung nhật ký, `Detail`) → `AC-ALL-04.4`. "Dịch theo mã lỗi (`error.code`)" chỉ ghi là **có thể làm sau, chưa phải yêu cầu**. Không lưu ngôn ngữ hay chủ đề lên server (không cột, không API). Nhãn nhóm quyền và nhãn mức do server trả hoặc nằm trong dữ liệu thì giữ nguyên; nhãn mức cảnh báo cố định trong client thì dịch.

## 4. SP và migration
**Không có.** Không stored procedure, không bảng, không cột, không migration, không đổi `database/baseline.json`. (`.agent/rules.md` mục Dữ liệu: mọi thao tác dữ liệu qua SP; module này không thao tác dữ liệu.)

## 5. Quyền và phạm vi nhà máy
**Không mã quyền mới, không chạm ma trận quyền** (`docs/domain/roles-permissions.md` giữ nguyên 4 vai trò, số mã không đổi). Ai cũng đổi được ngôn ngữ và chủ đề trên máy của mình, kể cả ở màn Đăng nhập. Không phạm vi nhà máy. Không tin giá trị nào từ `localStorage` để quyết định quyền: lựa chọn chỉ ảnh hưởng cách hiển thị.

## 6. Danh sách (GV-08)
Không có danh sách mới. Nhưng **mọi list hiện có** (tài khoản, vai trò, nhật ký, vị thế, đề nghị mua, danh mục, điều chuyển…) phải giữ nguyên phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm khi đổi sang `t`: nhãn ô lọc, nhãn trang, "Tất cả" đều qua từ điển; hành vi không đổi. Ô tìm kiếm bỏ dấu tiếng Việt (ví dụ ô tìm quyền) giữ nguyên ở cả hai ngôn ngữ.

## 7. Audit (GV-09)
Không ghi nhật ký: không đổi dữ liệu nghiệp vụ, không gọi API, lựa chọn chỉ ở trình duyệt. Giữ nguyên các dòng nhật ký hiện có (khóa hành động, `Detail`).

## 8. Swagger (GV-12)
Không có endpoint mới, không sửa endpoint. `/api/v1` và gói phản hồi `{ success, message, data, meta }` giữ nguyên; `message` lỗi do server trả hiển thị nguyên văn.

## 9. Test phải có
Quy ước chung: client không có bộ chạy test riêng; test logic thuần ở `server/tests/unit/` import file `.ts` không chạm DOM của `client/src/` (như `unit/sessionRefresh.test.ts`), nên logic lưu, đọc, định dạng phải là hàm thuần nhận storage, `matchMedia`, múi giờ làm tham số. Tên ca test chứa mã AC (D4).
- `unit/i18nStorage.test.ts`: không khóa, giá trị hỏng, kho lưu ném lỗi → `vi`; ghi lỗi bị nuốt (AC-ALL-04.1, .3, .8).
- `unit/themeStorage.test.ts`: tương tự cho `system`; `matchMedia` giả đổi theo máy (AC-ALL-05.1, .3, .4).
- `unit/i18nFormat.test.ts`: `1,234.5` ở cả `vi` và `en`; `dd/MM/yyyy HH:mm` đúng theo múi giờ truyền vào, không đổi khi múi giờ máy đổi; `null` → `—`; đáp án tính tay (AC-ALL-04.5).
- `unit/i18nMessages.test.ts`: `vi` và `en` cùng bộ khóa ở mọi file `messages/<module>.ts`, không giá trị rỗng, hàm có tham số cùng số tham số (AC-ALL-04.6).
- `unit/noHardcodedVietnamese.test.ts`: quét `.tsx` ngoài `client/src/i18n/`; danh sách miễn trừ chỉ giảm, về 0 ở T3; tự kiểm bộ lọc như `clientTokenStorage.test.ts` (AC-ALL-04.6).
- `unit/clientTokenStorage.test.ts` sửa theo điều kiện nới ở mục 3; thêm ca "đúng hai khóa" và so khóa của `theme-init.js` với `theme/` (AC-ALL-04.7, AC-ALL-05.5).
- Giao diện (Playwright MCP, `docs/playwright-mcp`): từng AC có phần trình duyệt ở `TRUY-VET-AC.md` mục 3c; mọi màn hình × {VI, EN} × {Sáng, Tối} × {375, 768, 1280} ở T4.
- Không có test API, không test CSDL (không SP). `npm test` và `tsc -b` + `vite build` phải xanh ở từng task.

## 10. Phụ thuộc
Không phụ thuộc module `server/`; không module nào phụ thuộc M12 ở mức `import` mã server. Ở `client/src/` mọi màn hình phụ thuộc `useI18n()` và `fmt`; `auth/` (cần `user.timeZone`). **Thứ tự bắt buộc: T1 (hạ tầng) xong và vào `dev` trước, rồi T2, T3 (không chung file, chạy song song được), cuối cùng T4 (sáng/tối, menu 375px, kiểm toàn bộ).** Chi tiết chia file ở `docs/plans/TASK-I18N-plan.md`.

### Khu vực file sẽ chạm theo task
| Task | Nhánh | Chạm |
|---|---|---|
| T1 hạ tầng | `feat/b19-i18n-ha-tang` | `client/src/i18n/` (`storage.ts`, `format.ts`, `I18nProvider.tsx`, `index.ts`, `messages/common.ts`, `messages/auth.ts`, `messages/layout.ts`), `main.tsx`, `App.tsx`, `auth/` (LoginPage, ChangePasswordDialog), `layout/` (AppLayout, RouteGuards), `ui/` (DataTable, Dialog), `api/client.ts` (chữ lỗi phía client), nút VI/EN ở Header và màn Đăng nhập, `index.html` (`lang`, `title`), test khung (`i18nStorage`, `i18nFormat`, `i18nMessages`, `noHardcodedVietnamese` với danh sách miễn trừ ban đầu), nới `clientTokenStorage.test.ts` |
| T2 nhóm vị thế | `feat/b20-i18n-vi-the` | `dashboard/`, `position/`, `delivery-plans/`, `purchase-requests/` + `messages/{dashboard,position,deliveryPlans,purchaseRequests}.ts`; thay `fmt` ở các chỗ gọi |
| T3 nhóm quản trị | `feat/b21-i18n-quan-tri` | `catalog/`, `imports/`, `blocks/`, `transfers/`, `users/`, `roles/`, `audit/`, `data-freshness/`, `home/`, `health/` + `messages/*` tương ứng; chốt danh sách miễn trừ về 0 |
| T4 sáng/tối và 375px | (nhánh đặt khi bắt đầu, ví dụ `feat/b22-i18n-sang-toi`) | `client/src/theme/`, `client/public/theme-init.js`, `client/index.html`, `client/src/index.css` (`@custom-variant dark`), cụm nút ở `layout/AppLayout.tsx`, `auth/LoginPage.tsx`; sửa menu 375px; kiểm toàn bộ bằng trình duyệt thật; test `themeStorage`, `clientTokenStorage` |

### Thứ tự kiểm (mỗi task, trước khi bàn giao)
1. `tsc -b` và `vite build` trong `client/`: thiếu khóa `en` hoặc import hỏng ở đây.
2. `cd server && npm run build && npm test`: gồm `i18n*`, `noHardcodedVietnamese`, `clientTokenStorage`.
3. Trình duyệt thật (Playwright MCP): VI rồi EN từng màn hình của task; đối chiếu AC ở `TRUY-VET-AC.md` mục 3c; chụp ảnh vào `docs/playwright-mcp`.
4. Đếm danh sách miễn trừ: giảm so với task trước (T3 về 0).
5. `verify-change`, ghi `NOT_RUN` kèm lý do cho phần chưa chạy được.
