# TASK-I18N — Giao diện song ngữ VI/EN và chế độ sáng/tối (kế hoạch, 01/11/2026)

Nguồn: `docs/open-questions.md` Q-059 (chủ dự án chốt 01/11/2026), `docs/chuyen-giao/USER-STORIES.md` (`US-ALL-04`, `US-ALL-05`), `docs/modules/M12-giao-dien-da-ngon-ngu.md`, đặc tả mục 9 và 11, `docs/chuyen-giao/TRUY-VET-AC.md` mục 3c, `docs/flows/USER-FLOWS.md` UF-15, `.agent/rules.md`.
Hạn: đóng băng code 09/11/2026 (Q-019). Một task = một nhánh = một PR vào `dev`; **T0 (nhánh `chore/story-i18n`, PR chứa file này) chỉ có tài liệu**, T1 → T4 là task code.

## 1. Vì sao làm, làm gì
Đặc tả mục 9 đã chốt "hai ngôn ngữ VI/EN, sáng/tối" từ 10/10/2026 nhưng V3 chưa có: client có khoảng 1.428 dòng chữ Việt viết cứng, ngày giờ đọc bằng `toLocale…('vi-VN')` rời rạc ở audit, catalog, dashboard, position, số bằng `Intl.NumberFormat('en-US')` ở nhiều màn, múi giờ `'Asia/Ho_Chi_Minh'` viết cứng, CSS chỉ theo `prefers-color-scheme`, chưa có nút nào. Bốn quyết định ở Q-059: tự viết (không thêm thư viện), lưu `localStorage` hai khóa, không dịch thông báo server và dữ liệu danh mục, một quy ước số và ngày giờ. Không cần mã quyền, SP, schema, API.

## 2. Điều kiện sẵn sàng (Definition of Ready), kiểm 01/11/2026
| Điều kiện | Tình trạng |
|---|---|
| Gói module đủ 10 mục | M12 viết ở T0; chờ chủ dự án duyệt PR của T0 |
| Story, AC có mã, trỏ BR và quyền | `US-ALL-04` (8 AC), `US-ALL-05` (7 AC); không có BR (đặc tả 9, 11); không mã quyền |
| `NEEDS_CONFIRMATION` chặn | Không (Q-059 `CONFIRMED`). Một điểm cần chủ dự án đọc lại: mục 7 |
| Mã quyền trong ma trận | Không cần mã mới |
| Chủ dự án duyệt Gói module | Chờ PR của T0 |
Hết thiếu thì T1 mới bắt đầu. Thư viện: **không thêm** (`DANH-SACH-CONG-NGHE-XIN-DUYET.md` không đổi).

## 3. Thiết kế (tóm tắt; chi tiết I-P-O ở M12 mục 3)
- Context + từ điển có kiểu: mỗi `messages/<module>.ts` xuất `vi` và `en: typeof vi`-cùng-khóa; `index.ts` gộp thành `t`. Hook `useI18n()` trả `{ language, setLanguage, t, fmt }`.
- Logic thuần (đọc, ghi `localStorage`, quyết định chủ đề, định dạng) tách khỏi React để test được ở `server/tests/unit/` — **client không có bộ chạy test riêng và không thêm** (xem `unit/sessionRefresh.test.ts`).
- `fmt`: số `1,234.5` một quy ước; ngày giờ `dd/MM/yyyy HH:mm` một kiểu; múi giờ lấy từ `user.timeZone` (`APP_TIMEZONE` do server trả, đã có ở `client/src/auth/authApi.ts`).
- Chủ đề: Tailwind 4 mặc định chỉ có `dark:` theo media query; thêm một dòng `@custom-variant dark (&:where(.dark, .dark *));` và đặt lớp `dark` trên `<html>` để cả 240 chỗ `dark:` hiện có chạy theo lớp mà **không sửa từng màn hình**. Áp sớm bằng file riêng `client/public/theme-init.js` (không dùng script nội tuyến vì `helmet()` mặc định cấm; Q-058).
- Tránh đụng file giữa các nhóm: **T1 tạo sẵn đủ mọi file `messages/<module>.ts`** (đối tượng `vi`, `en` rỗng hợp lệ) và `index.ts` đã import hết; T2, T3 chỉ điền file của mình, không sửa `index.ts`, không sửa `common.ts`.

## 4. Các task code

### T1 — Hạ tầng · nhánh `feat/b19-i18n-ha-tang` (làm trước, chặn T2, T3, T4)
- Tạo: `client/src/i18n/` (`storage.ts`, `format.ts`, `I18nProvider.tsx`, `index.ts`, `messages/common.ts`, và **một file rỗng hợp lệ cho từng module**: `auth`, `layout`, `dashboard`, `position`, `deliveryPlans`, `purchaseRequests`, `catalog`, `imports`, `blocks`, `transfers`, `users`, `roles`, `audit`, `dataFreshness`, `home`, `health`).
- Dịch hết phần của T1: `client/src/auth/` (LoginPage, ChangePasswordDialog; AuthProvider nếu có chữ), `client/src/layout/` (AppLayout, RouteGuards), `client/src/ui/` (DataTable: nhãn phân trang Tất cả/50/20/10, "Tìm", "Lọc", trạng thái trống; Dialog), `client/src/api/` (chữ lỗi do chính client sinh, ví dụ mất kết nối; thông báo server giữ nguyên), `client/src/App.tsx`, `client/src/main.tsx` (bọc Provider), `client/index.html` (`lang`, `title`).
- Nút VI/EN ở Header (`AppLayout.tsx`) và góc trên màn Đăng nhập; `html lang`, `document.title`.
- Test: `unit/i18nStorage.test.ts`, `unit/i18nFormat.test.ts`, `unit/i18nMessages.test.ts`, `unit/noHardcodedVietnamese.test.ts` (kèm danh sách miễn trừ ban đầu = số chuỗi hiện có của mọi thư mục ngoài T1, chia hai khối "T2" và "T3" cách nhau để hai PR sau không sửa chung hàng), nới `unit/clientTokenStorage.test.ts` đúng điều kiện ở `AC-ALL-04.7` (cho phép `localStorage` trong `client/src/i18n/` và `client/src/theme/`; ca khẳng định đúng hai khóa).
- Bàn giao: `tsc -b`, `vite build`, `npm test` xanh; trình duyệt thật: Đăng nhập và khung đổi VI ↔ EN; ghi con số danh sách miễn trừ.
- AC kiểm: `AC-ALL-04.1 → .3`, `.5` (hạ tầng), `.6` (khung), `.7`, `.8`.

### T2 — Nhóm vị thế · nhánh `feat/b20-i18n-vi-the` (sau T1; song song T3)
Thư mục (số file, số dòng nguồn, đo 01/11/2026): `client/src/dashboard/` (2 file, 417), `client/src/position/` (7, 1.347), `client/src/delivery-plans/` (4, 1.019), `client/src/purchase-requests/` (7, 1.147): tổng khoảng 3.930 dòng.
Điền `messages/{dashboard,position,deliveryPlans,purchaseRequests}.ts`; thay mọi `toLocale…('vi-VN')`, `Intl.NumberFormat('en-US')`, `'Asia/Ho_Chi_Minh'` trong các thư mục này bằng `fmt`; giảm phần "T2" của danh sách miễn trừ về 0.
Chú ý: nhãn mức cảnh báo (CRITICAL, WARNING, BALANCED, OVERSTOCK, NO_DEMAND) ở `position/positionUi.tsx` dịch theo `t`, vẫn kèm chữ hoặc biểu tượng; ô tìm không dấu (nếu có) giữ nguyên ở cả hai ngôn ngữ. Giữ nguyên hành vi phân trang, sắp xếp, lọc, tìm.
AC kiểm: `AC-ALL-04.2`, `.4`, `.5` cho các màn này; bắt chéo `AC-POS-*`, `AC-SUP-*` không hồi quy (kiểm nhanh bằng trình duyệt thật).

### T3 — Nhóm quản trị · nhánh `feat/b21-i18n-quan-tri` (sau T1; song song T2)
Thư mục: `client/src/catalog/` (6, 1.607), `client/src/imports/` (8, 1.234), `client/src/blocks/` (3, 439), `client/src/transfers/` (3, 409), `client/src/users/` (3, 644), `client/src/roles/` (3, 522), `client/src/audit/` (3, 344), `client/src/data-freshness/` (2, 51), `client/src/home/` (1, 48), `client/src/health/` (1, 103): tổng khoảng 5.400 dòng (nặng hơn T2).
Điền `messages/{catalog,imports,blocks,transfers,users,roles,audit,dataFreshness,home,health}.ts`; thay `toLocale…` và `Intl.NumberFormat` rời; giảm phần "T3" của danh sách miễn trừ. **T3 chốt: danh sách miễn trừ chỉ còn chú thích và tên riêng ghi rõ lý do** (`AC-ALL-04.6`).
Chú ý: tên và mô tả vai trò, nhãn nhóm và nhãn mã quyền (server trả), nội dung `Detail` của nhật ký là dữ liệu: không dịch (`AC-ALL-04.4`). Lỗi 409 hiển thị nguyên văn server.
AC kiểm: `AC-ALL-04.2`, `.4`, `.5`, `.6` (về 0).

### T4 — Sáng/tối và menu 375px · nhánh đề xuất `feat/b22-i18n-sang-toi` (sau T1; làm cuối vì đụng Header và kiểm toàn bộ)
- Tạo `client/src/theme/` (`themeStorage.ts`, `ThemeProvider.tsx`, `ThemeToggle.tsx`), `client/public/theme-init.js`, nạp ở `client/index.html`; `client/src/index.css` thêm `@custom-variant dark`; nút ba trạng thái gom cụm với nút VI/EN ở `AppLayout.tsx` và `LoginPage.tsx`; sửa menu 375px (hiện 4 hàng): Header ≤ 2 hàng, không cuộn ngang, mọi mục tới được.
- Chữ của nút và menu qua `t` (file `messages/layout.ts`, `auth.ts` của T1).
- Test: `unit/themeStorage.test.ts`; `unit/clientTokenStorage.test.ts` thêm so khóa của `theme-init.js` với `theme/`.
- Kiểm toàn bộ bằng trình duyệt thật: mọi màn hình × {VI, EN} × {Sáng, Tối} × {375×812, 768×1024, 1280×800}, ảnh lưu `docs/playwright-mcp`.
- AC kiểm: `AC-ALL-05.1 → .7`, `AC-ALL-04.2` ở cụm nút.

## 5. Thứ tự và lịch (đề xuất, hạn đóng băng 09/11/2026)
| Ngày | Việc | Ghi chú |
|---|---|---|
| 01 → 02/11 | T0 (PR tài liệu này) duyệt, merge | Quyết định merge: phiên điều phối cùng chủ dự án |
| 02 → 03/11 | T1 | Chặn T2, T3, T4: không bắt đầu khi T1 chưa vào `dev` |
| 04 → 07/11 | T2 và T3 song song (hai phiên, hai nhánh, **không chung file**) | Merge T2 hoặc T3 nào xong trước thì cái còn lại cập nhật `dev` (`sync_with_base_branch`); hai PR chỉ có thể xung đột ở danh sách miễn trừ, đã tách khối |
| 07 → 08/11 | T4 | Sau khi T2, T3 vào `dev`, vì kiểm toàn bộ cần đủ màn hình đã dịch |
| 09/11 | Đệm, `docs/tien-do.md`, verify-change cuối | Đóng băng code |
Mỗi task xong mới sang task kế tiếp; mỗi task chạy skill `verify-change` và bàn giao theo mẫu; `NOT_RUN` ghi kèm lý do.

## 6. Rủi ro
| Rủi ro | Cách giảm |
|---|---|
| Hai nhóm sửa chung file → xung đột | T1 tạo sẵn mọi file `messages/<module>.ts` và `index.ts`; mỗi nhóm chỉ sửa thư mục của mình; danh sách miễn trừ chia khối; chữ dùng chung chỉ T1 thêm vào `common.ts` (nhóm sau thiếu thì đặt khóa trong file module của mình) |
| Bỏ sót chuỗi tiếng Việt | Test quét `.tsx` ngoài `i18n/` (danh sách miễn trừ chỉ giảm, về 0) + duyệt bằng trình duyệt thật ở EN |
| `fmt` đổi hiển thị số, ngày ở màn đã có đáp án tính tay | Chỉ đổi **cách hiển thị**, không đổi công thức (G3); test `i18nFormat` có đáp án tính tay; kiểm bằng ảnh trước/sau ở T2, T3 |
| Chuyển `dark:` sang lớp làm đổi giao diện tối hiện có | T4 kiểm ảnh trước/sau ở mọi màn hình tối; `@custom-variant` chỉ đổi điều kiện kích hoạt, không đổi màu |
| `localStorage` làm yếu test chống lưu token | Nới có điều kiện, kèm ca khẳng định đúng hai khóa; vẫn cấm `sessionStorage`, cookie, IndexedDB, Cache Storage (`AC-ALL-04.7`) |
| Script nội tuyến bị CSP chặn nếu sau này server hoặc proxy phục vụ giao diện | Dùng `client/public/theme-init.js`, không nội tuyến |
| Thời gian: T3 nặng (khoảng 5.400 dòng) | Bắt đầu T3 ngay khi T1 vào `dev`; nếu 06/11 chưa xong, phiên điều phối quyết định chuyển bớt thư mục sang người làm khác, không tự đổi phạm vi |

## 7. Điểm mơ hồ chủ dự án nên đọc lại ở PR của T0
1. **Nhãn nhóm quyền và nhãn mã quyền** ở màn Phân quyền do server trả bằng tiếng Việt (`permissionCatalog.ts`), trong khi đặc tả mục 3.3 (dòng "Danh mục quyền") ghi "nhãn VI/EN ở giao diện". Theo Q-059 (3), T0 ghi: giữ nguyên, không dịch (là dữ liệu từ server). Nếu muốn dịch thì phải thêm bản tiếng Anh ở server hoặc bảng nhãn ở client theo mã quyền: việc ngoài Q-059, chưa làm.
2. T4 chưa có tên nhánh trong yêu cầu: T0 đề xuất `feat/b22-i18n-sang-toi`.
3. `document.title` mỗi ngôn ngữ một câu (đề xuất: "PremixTrack — Theo dõi tồn kho premix" / "PremixTrack — Premix inventory tracking"); T1 chốt chữ.
4. File áp chủ đề sớm đặt ở thư mục mới `client/public/` (đề xuất vì CSP); chấp nhận thư mục mới này không?
5. Test của client đặt ở `server/tests/unit/` vì client không có bộ chạy test (không thêm thư viện); hàm thuần nhận kho lưu làm tham số là hệ quả.

## 8. Việc ngoài kế hoạch (ghi lại, không làm)
Dịch thông báo lỗi server theo mã lỗi (`error.code`): có thể làm sau, chưa phải yêu cầu. Lưu ngôn ngữ, chủ đề ở server theo tài khoản: không (không cột, không API). Thêm ngôn ngữ thứ ba: không.
