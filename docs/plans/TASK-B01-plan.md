# TASK-B01 — Bước 1 (F01a): đăng nhập, xem mình, đổi mật khẩu

Ngày: 16/10/2026 · Nhánh `dev` · Nguồn: kế hoạch mục 4 bước 1, đặc tả 5.1, 6.2, 11, E.0–E.4, `FEATURE-01-auth.md`.

## 1. Phạm vi
- Trong: `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password`, `POST /auth/logout`; Guard đăng nhập + Guard quyền (toàn cục, mặc định từ chối); rate limit đăng nhập; audit đăng nhập, đổi mật khẩu; CLI tạo ADMIN đầu tiên; giao diện đăng nhập, đổi mật khẩu.
- Ngoài (bước 2, 14): danh sách / tạo / sửa / khóa tài khoản, vai trò, ma trận quyền, màn hình nhật ký.
- Non-goals (2.3): không thêm gì ngoài đặc tả. Không có quên mật khẩu, tự đăng ký, SSO.

## 2. Quyết định
| # | Quyết định | Lý do |
|---|---|---|
| D1 | JWT Bearer (HS256). Hạn đặt bằng `JWT_EXPIRES_IN` trong `.env`, mặc định `8h` (chủ dự án chốt 16/10/2026 để đổi không cần sửa code). Token chỉ có `sub` (UserID) và `jti`. Vai trò, quyền, phạm vi nhà máy đọc lại qua `usp_Auth_GetCurrentUser` mỗi request (A6) | Danh sách công nghệ mục 2.1 #7, Q-N05 chưa có trả lời khác; Phụ lục B "quyền cũ trong phiên" |
| D2 | Client giữ token **chỉ trong bộ nhớ** (chủ dự án chọn 16/10/2026). F5 hoặc tab mới phải đăng nhập lại | Đặc tả mục 11: không lưu `localStorage` |
| D3 | Guard toàn cục (`APP_GUARD`): mọi route cần đăng nhập, trừ route gắn `@Public()` (health, login, logout). Quyền theo mã gắn bằng `@RequirePermission('<mã>')` | G5 deny by default; đặc tả 3.4 |
| D4 | Đăng xuất: client bỏ token; server ghi `jti` vào danh sách thu hồi trong bộ nhớ tới khi token hết hạn → token cũ gọi API bị 401 (AC-01.07). Khởi động lại server thì danh sách mất (token cũ dùng lại được tới hạn 8 giờ) | Không đổi schema ở bước này; ghi rõ giới hạn |
| D5 | Rate limit tự viết (không thêm thư viện): hàm thuần `auth/domain/loginThrottle.ts` + kho trong bộ nhớ theo IP. Chỉ đếm lần **sai thông tin đăng nhập** (401); lần thứ 6 trong 15 phút → 429, kể cả mật khẩu đúng | Đặc tả 5.1, 6.2; danh sách công nghệ không có `express-rate-limit`/`@nestjs/throttler` |
| D6 | Audit: `usp_Audit_Write` (chỉ INSERT). Đăng nhập đúng/sai ghi từ service; đổi mật khẩu thành công ghi **trong** `usp_Auth_ChangePassword` (cùng transaction); sai mật khẩu cũ ghi FAILURE từ service. Lần bị chặn 429 không ghi (tránh bị dùng để làm đầy bảng) | GV-09, E.2 |
| D7 | Thêm `TooManyRequestsError` (429) vào `common/errors.ts` và Exception Filter | Gói lỗi chuẩn cho 429 |
| D8 | `JWT_SECRET` (≥ 32 ký tự) đọc từ `.env`. Thiếu: `NODE_ENV=production` thì không khởi động; máy dev/test sinh khóa ngẫu nhiên mỗi lần chạy (token mất hiệu lực khi khởi động lại) và cảnh báo | Không có bí mật mặc định trong code |
| D10 | Đổi mật khẩu thành công: thu hồi **mọi** token của người dùng phát tới lúc đổi (kể cả máy khác), phản hồi trả token mới cho phiên hiện tại (chủ dự án chọn 16/10/2026). Mốc thu hồi giữ trong bộ nhớ như D4. **Kỹ thuật có đánh đổi:**<br>- `iat` chỉ có độ phân giải giây, nên token mới lấy `iat` là giây kế tiếp sau mốc, tức sớm hơn giờ phát thật tối đa 1 giây. Nếu không làm vậy, token mới phát trong cùng giây sẽ bị thu hồi nhầm.<br>- `exp` tính từ chính `iat` này (`jsonwebtoken/sign.js`: `timestamp = payload.iat`), nên thời hạn vẫn đúng 8h; có test unit kiểm.<br>- Hướng thay thế nếu cần đúng ngữ nghĩa `iat`: (a) phát token mới với `iat` thật rồi miễn thu hồi riêng `jti` của token đó; hoặc (b) không trả token mới, bắt đăng nhập lại (đơn giản nhất, nhưng ngược lựa chọn của chủ dự án) | Đổi mật khẩu thường vì nghi lộ mật khẩu |
| D9 | Swagger `/api/docs` **chưa** giới hạn `api-docs.view`: trình duyệt mở thẳng trang không gửi được Bearer. Ghi Q-005 | Tiến độ bước 0 đã hứa giới hạn ở F01 |

## 3. Thành phần
- SQL: `database/procedures/audit/usp_Audit_Write.sql`; `database/procedures/auth/usp_Auth_GetUserForLogin.sql`, `usp_Auth_GetCurrentUser.sql`, `usp_Auth_ChangePassword.sql`, `usp_Auth_CreateInitialAdmin.sql`.
- Server: `src/common/audit/` (cổng + cài đặt `usp_Audit_Write`), `src/common/http/swagger.ts`; `src/modules/auth/` (controllers, dto, guards, services, domain/loginThrottle.ts, ports.ts, repositories, infrastructure); `src/cli/create-admin.ts`; `src/config/config.module.ts`; cấu hình `JWT_SECRET`, `JWT_EXPIRES_IN`.
- Client: `api/client.ts` (gắn Bearer, 401 → về đăng nhập, 403 chỉ báo lỗi), `auth/` (trạng thái phiên, trang đăng nhập, hộp đổi mật khẩu), `health/HealthCard.tsx`, `App.tsx`.
- Test: unit (`loginThrottle`, `authServices`, `jwtTokenService`, `authInfrastructure`, `clientTokenStorage`, thêm vào `configuration`, `http-exception.filter`); e2e `tests/e2e/auth.e2e.test.ts` (Controller, Guard, Service, bcrypt, JWT thật; repository, audit giả; `ProbeController` chỉ trong test để kiểm 403); db `tests/db/auth.db.test.ts` (trong transaction rồi hoàn tác). Không dùng `@nestjs/testing` (không có trong danh sách công nghệ): module test tự ghép từ `AUTH_SERVICES`.

## 4. Rủi ro
- Không có DB trên máy agent: `test:db`, chạy SP, đăng nhập thật trên giao diện là `NOT_RUN` tới khi chủ dự án tạo DB.
- IP sau reverse proxy: `req.ip` là IP của proxy nếu không bật `trust proxy`. Máy dev qua proxy Vite: mọi người dùng chung một IP. Ghi vào ghi chú bước triển khai.
- Danh sách thu hồi (D4, D10) và đếm lần sai (D5) nằm trong bộ nhớ: khởi động lại server là mất; chạy nhiều tiến trình server thì không dùng chung.

## 5. Tài liệu theo 6 bước (GV-15, E.4 mục 1)

**User Story**
- US-01a.1 Là người dùng (mọi vai trò), tôi muốn đăng nhập bằng tài khoản được cấp để dùng hệ thống theo đúng quyền của mình.
- US-01a.2 Là người dùng, tôi muốn xem thông tin tài khoản, vai trò, phạm vi nhà máy của mình để biết mình được làm gì.
- US-01a.3 Là người dùng, tôi muốn đổi mật khẩu của mình để giữ an toàn tài khoản; mọi phiên cũ phải hết hiệu lực.
- US-01a.4 Là người dùng, tôi muốn đăng xuất để người khác dùng cùng máy không vào được bằng phiên của tôi.
- US-01a.5 Là ADMIN (chủ hệ thống), tôi muốn tạo tài khoản ADMIN đầu tiên bằng lệnh CLI để bắt đầu dùng hệ thống mới mà không ghi mật khẩu vào file.
- US-01a.6 Là ADMIN, tôi muốn mọi lần đăng nhập đúng / sai và đổi mật khẩu được ghi nhật ký để tra cứu khi có sự cố.

**AC (Given-When-Then)**
| Mã | Given | When | Then |
|---|---|---|---|
| AC-01.01 | Tài khoản đang hoạt động | Đăng nhập đúng tên, mật khẩu | 200, có token Bearer; `GET /auth/me` trả đúng người, quyền, phạm vi; không có mật khẩu, hash |
| AC-01a.L1 | — | Sai mật khẩu / tên không có / tài khoản khóa | 401, cùng một thông báo; nhật ký FAILURE |
| AC-01a.L2 | Một IP đã sai 5 lần trong 15 phút | Đăng nhập lần 6 (kể cả đúng) | 429, header `Retry-After` |
| AC-01.02 | Không có token / token sai / hết hạn / đổi thuật toán | Gọi API cần đăng nhập | 401 |
| AC-01a.P1 | Đăng nhập vai trò thiếu mã quyền | Gọi API có `@RequirePermission` | 403 (sau khi đã qua 401) |
| AC-01a.A6 | Đang đăng nhập | ADMIN khóa tài khoản / bỏ quyền | Request kế tiếp 401 / 403, không cần đăng nhập lại |
| AC-01.06 | Đang đăng nhập | Đổi mật khẩu với mật khẩu hiện tại sai | 400; mật khẩu cũ vẫn đăng nhập được; nhật ký FAILURE |
| AC-01a.C1 | Đang đăng nhập ở 2 máy | Đổi mật khẩu đúng (mới ≥ 8 ký tự) | 200 + token mới; token cũ ở cả 2 máy 401; mật khẩu mới đăng nhập được, cũ 401; nhật ký SUCCESS cùng transaction |
| AC-01.07 | Đang đăng nhập | Đăng xuất | Token đó gọi API → 401 |
| AC-01a.CLI | Chưa có ADMIN hoạt động | Chạy `npm run create-admin` | Tạo ADMIN, nhật ký `user.create`; chạy lần 2 → báo đã có ADMIN |

**I-P-O**: xem đặc tả 5.1 (Đăng nhập, Đăng xuất, Xem mình, Đổi mật khẩu); bổ sung của bản 3: đầu ra đăng nhập và đổi mật khẩu có `accessToken`, `tokenType`, `expiresIn` (JWT Bearer).

**User Flow**: đặc tả 6.2 (không đổi).
