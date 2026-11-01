# TASK-AUTH-REFRESH — Refresh token HttpOnly theo Q-012 (kế hoạch, 01/11/2026)

Nguồn: `docs/open-questions.md` Q-012 (đã bổ sung 01/11/2026), Q-N05 (chờ giảng viên), `docs/modules/M01-auth.md`, `docs/features/FEATURE-01-auth.md`, đặc tả 3.4, 5.1, mục 11, `.agent/rules.md`, skill `change-database`.
Nhánh dự kiến: `feat/auth-refresh-token` (cắt từ `dev` mới nhất). Một task, một nhánh, một PR; **duyệt theo 4 chặng**, mỗi chặng dừng chờ chủ dự án.

## 1. Vì sao làm

Hiện tại access token sống 8 giờ, không có refresh. Hệ quả: (a) XSS lấy được token dùng cả ca; (b) F5 là mất phiên; (c) danh sách thu hồi nằm trong RAM, khởi động lại server thì token đã đăng xuất sống lại; (d) chưa khớp mô tả slide Access + Refresh. Hybrid (Q-12) giải quyết cả bốn mà **không đụng chỗ đang tốt**: Bearer trong bộ nhớ, quyền đọc CSDL mỗi request (A6), rate limit đăng nhập, `helmet`.

## 2. Điều kiện sẵn sàng (DoR) cần chủ dự án quyết ở chặng 0

| Điều kiện | Tình trạng | Cần |
|---|---|---|
| Gói module M01 đủ 10 mục, có AC cho refresh | **Thiếu** (M01 chưa nói refresh) | Chặng 0 bổ sung, chủ dự án duyệt |
| Câu hỏi không chặn | Q-N05 còn chờ thầy | Chủ dự án chốt **làm trước khi thầy trả lời** (rủi ro: nếu thầy chọn cookie hoàn toàn thì sửa lại 1 → 2 ngày, ghi ở Q-N05) |
| Thư viện mới | **Không cần.** `res.cookie`, `res.clearCookie` có sẵn trong Express; đọc cookie bằng hàm nhỏ tự viết cạnh `bearerTokenOf`; băm SHA-256 dùng `node:crypto`. Không thêm `cookie-parser`, không dùng `passport` | Không |
| Mã quyền | `/auth/refresh` là route công khai như `/auth/login` (đặc tả 3.4), không thêm quyền | Không |

## 3. Thiết kế

**Token**
| | Access token | Refresh token |
|---|---|---|
| Dạng | JWT HS256 như hiện tại (`sub`, `jti`) | Chuỗi ngẫu nhiên 32 byte (`randomBytes`), **không phải JWT** |
| Lưu | Bộ nhớ trang (như nay) | Cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth` (Q-012) |
| TTL | **15 phút** (đổi `JWT_EXPIRES_IN` mặc định `8h` → `15m`) | 7 ngày (`REFRESH_TOKEN_TTL_DAYS=7`) |
| Ở server | Không lưu; thu hồi bằng danh sách RAM như nay (chỉ còn tối đa 15 phút rủi ro khi restart) | Chỉ lưu **SHA-256** trong `dbo.sys_Refresh_Token` (chuỗi ngẫu nhiên entropy cao nên không cần bcrypt) |

`Secure` bật khi `NODE_ENV=production`, tắt ở dev http (Vite proxy cùng origin).

**Luồng**
1. `POST /auth/login`: như nay, thêm: sinh refresh token, lưu hash, `Set-Cookie`. Body vẫn `{ accessToken, tokenType, expiresIn, user }` (**không** có `refreshToken` trong body, vì cookie HttpOnly; lệch slide, hỏi thầy kèm Q-N05).
2. `POST /auth/refresh` (công khai): đọc cookie → `usp_Auth_RotateRefreshToken` → trả `{ accessToken, tokenType, expiresIn, user }` + cookie mới. Không cookie, sai, hết hạn, đã thu hồi, tài khoản khóa → 401 và xóa cookie.
3. `POST /auth/logout`: thu hồi access token đang gửi (như nay) **và** hash refresh trong cookie; `clearCookie` cùng `path`.
4. `POST /auth/change-password` và đặt lại mật khẩu / khóa / xóa tài khoản: thu hồi mọi refresh token của user (thêm vào chỗ đang thu hồi access token).
5. Client mở trang (F5): gọi `/auth/refresh` một lần để khôi phục phiên; API trả 401 thì thử refresh một lần rồi gửi lại request, vẫn 401 thì về trang đăng nhập.

**Xoay vòng và reuse detection (bản đơn giản)**: `usp_Auth_RotateRefreshToken` chạy trong **một transaction**: kiểm token còn hạn và chưa dùng → đánh dấu `UsedAt` → chèn token mới. Token **đã dùng** mà bị trình lại → thu hồi **mọi** refresh token của user, rồi báo 401.
Hai bẫy phải xử lý đúng:
- `THROW` trong `CATCH` sau `ROLLBACK` sẽ **hủy luôn việc thu hồi**. Phải `COMMIT` phần thu hồi trước, rồi mới `THROW 50401` ngoài transaction. Có ca `test:db` riêng cho điều này.
- React 19 `StrictMode` chạy effect hai lần ở dev, hai lần refresh song song sẽ tự kích hoạt reuse detection và đá chính mình ra. Client **bắt buộc dùng chung một Promise đang chạy** (single-flight) cho mọi lần refresh.

## 4. Các chặng (dừng chờ duyệt sau mỗi chặng)

### Chặng 0 — Tài liệu (không code)
Làm: bổ sung M01 (mục 1 story/AC, mục 3 I-P-O thêm `/auth/refresh`, mục 4 SP, mục 7 audit, mục 8 Swagger; ghi lại dòng "đã duyệt ngày …" mới vì Gói module đã duyệt 26/10 nay đổi), `USER-STORIES.md`, `TRUY-VET-AC.md`, đặc tả 5.1, mục 11 và GV-11 (câu "token không lưu localStorage" giữ, thêm refresh cookie), `FEATURE-01-auth.md`, `CAU-HOI-GUI-GIANG-VIEN.md` và `DANH-SACH-CONG-NGHE-XIN-DUYET.md` (Q-N05 đang ghi "chủ dự án rà lại Q-012": đổi thành đã rà xong, theo Hybrid), `KE-HOACH-XAY-DUNG-LAI.md` (thêm bước), `docs/tien-do.md`.
Story mới **US-ALL-03: Duy trì phiên đăng nhập** (F01a), đặt cạnh US-ALL-01/02; AC theo mẫu `AC-ALL-03.n`:
- `.1` (Security) đăng nhập đặt cookie refresh đúng cờ `HttpOnly; Secure (production); SameSite=Strict; Path=/api/v1/auth`, không có refresh token trong body.
- `.2` (Happy) refresh xoay vòng: trả access token mới + cookie mới, token cũ không dùng lại được.
- `.3` (Security) dùng lại token đã xoay → 401, thu hồi mọi refresh token của user, có dòng nhật ký.
- `.4` (Happy) đăng xuất thu hồi refresh trong CSDL và xóa cookie; refresh sau đó → 401.
- `.5` (Security) đổi mật khẩu, đặt lại mật khẩu, khóa hoặc xóa tài khoản → mọi refresh token của người đó bị thu hồi.
- `.6` (Happy) F5 vẫn còn phiên; access token hết hạn thì tự refresh rồi gọi lại, không bị về trang đăng nhập.
Sửa AC có sẵn: `AC-ALL-02.3` ("gọi API sau đó → 401") giữ nguyên; thêm ghi chú logout còn thu hồi refresh.
**Chủ dự án duyệt:** nội dung story, AC, Gói module M01 sau sửa, và quyết định làm trước khi thầy trả lời Q-N05 (điều kiện 3 của DoR).

### Chặng 1 — CSDL (stored procedure trước)
- Migration `006_sys_Refresh_Token.sql` + sửa baseline `PremixTrack_V3_Schema.sql`, ERD, `database/baseline.json` (G2).
- Bảng `dbo.sys_Refresh_Token`: `TokenID BIGINT IDENTITY` (PK), `UserID INT NOT NULL` (FK `sys_User`), `TokenHash CHAR(64) NOT NULL` (UQ), `IssuedAt`, `ExpiresAt` (CHECK `ExpiresAt > IssuedAt`), `UsedAt NULL`, `RevokedAt NULL`, `IpAddress NULL`; mặc định `SYSUTCDATETIME()`; chỉ mục theo `UserID`. Đủ 6 ràng buộc theo `skill.md`.
- SP (mỗi cái một file trong `database/procedures/auth/`, có TRY/CATCH + transaction): `usp_Auth_IssueRefreshToken`, `usp_Auth_RotateRefreshToken`, `usp_Auth_RevokeRefreshToken`, `usp_Auth_RevokeUserRefreshTokens`. Thời điểm hiện tại truyền từ `AppClock` (G9), SP không tự gọi hàm giờ.
- `usp_Auth_RotateRefreshToken` đọc rồi ghi nên dùng `WITH (UPDLOCK, HOLDLOCK)` (skill `change-database`, bước 3e): hai request refresh cùng token không được cùng thành công. Lỗi nghiệp vụ chỉ `THROW 50401` (G7); riêng nhánh reuse **lệch khuôn mẫu** `ROLLBACK; THROW` của skill một cách có chủ đích (commit thu hồi rồi mới THROW), ghi rõ trong comment SP.
- Dọn token hết hạn: **chưa làm** (chưa có số đo; ghi vào rủi ro).
- Test `server/tests/db/refreshToken.db.test.ts` chạy trong transaction rồi hoàn tác (G8): xoay vòng thành công, token cũ bị từ chối, reuse thu hồi cả user và **còn hiệu lực sau THROW**, hết hạn, đã thu hồi.
**Chủ dự án duyệt:** từng lệnh `sqlcmd` (backup trước migration; hoàn tác `DROP TABLE` khi bảng còn rỗng) và số ca `test:db` PASS.

### Chặng 2 — API (NestJS)
- `ports.ts`: thêm `RefreshTokenRepository`; `TokenService` thêm sinh, băm refresh token (hàm thuần trong `infrastructure/`).
- `repositories/sql-refresh-token.repository.ts`; `services/refresh-session.service.ts` (mới); sửa `login`, `logout`, `change-password`, `reset-user-password`, khóa / xóa tài khoản để thu hồi refresh.
- Mỗi use case một service, một phương thức công khai (DEC-18): `RefreshSessionService` riêng, không nhét vào `LoginService`. Nhật ký (GV-09) cho `auth.refresh.reuse` (FAILURE, cảnh báo bị đánh cắp) và `auth.logout`; refresh thành công thường không ghi để tránh làm đầy `sys_Audit_Log`.
- `controllers/auth.controller.ts`: thêm `POST /auth/refresh`; hàm đọc, đặt, xóa cookie cạnh `auth.decorators.ts`.
- `config/configuration.ts`: `REFRESH_TOKEN_TTL_DAYS`, `COOKIE_SECURE`; `JWT_EXPIRES_IN` mặc định `15m`; `.env.example`.
- Không bật CORS, không `credentials` (cùng origin, Q-012).
- Test theo mẫu của dự án: `server/tests/unit/refreshTokenSqlContract.test.ts` (kiểm tĩnh repository khớp file `.sql`: tên SP, tham số, cột trả về, G3, G7, như `blockSqlContract.test.ts`); sửa `configuration.test.ts` và `jwtTokenService.test.ts` đang khẳng định hạn mặc định 8h (28 800 giây) thành 15 phút. Đây là đổi theo quyết định Q-012 (thay chốt 16/10/2026), ghi rõ trong PR, không phải làm yếu test.
- Test: unit (service refresh với repository giả, cờ cookie), e2e (đăng nhập có cookie đúng cờ; refresh xoay vòng; reuse; logout xóa cookie; không cookie → 401; Swagger cập nhật).
**Chủ dự án duyệt:** `npm run build`, `npm test` PASS và đọc lại các cờ cookie.

### Chặng 3 — Giao diện (React)
- `api/client.ts`: refresh single-flight, thử lại một lần khi 401 (trừ `/auth/login`, `/auth/refresh`), sửa chú thích đầu file.
- `auth/AuthProvider.tsx`: khôi phục phiên lúc mở trang, có trạng thái "đang kiểm phiên" để không nháy trang đăng nhập; `authApi.ts`: thêm `refreshSession`.
- Cập nhật `clientTokenStorage.test.ts` (token vẫn không ở `localStorage`, `sessionStorage`, `document.cookie`).
- Test client theo cách dự án vẫn làm từ trước tới nay (không thêm thư viện): (1) test tĩnh ở `server/tests/unit` quét `client/src` (mẫu `clientTokenStorage.test.ts`, giữ nguyên, vẫn đúng vì client không bao giờ đọc cookie HttpOnly); (2) kiểm giao diện bằng **Playwright MCP** do agent chạy trên server + client thật và DB `PremixTrack_V3` (công cụ của agent, không nằm trong `package.json`), ảnh lưu `docs/playwright-mcp/kq-*.png`, kết quả ghi vào `docs/tien-do.md`. Các ca cần kiểm: F5 giữ phiên, access hết hạn tự refresh, logout rồi F5 về đăng nhập, mở hai tab, 375px. Phần logic single-flight / retry tách ra file thuần (không import DOM) để test ở `server/tests/unit` import được.
**Chủ dự án duyệt:** màn hình và kết quả Playwright MCP.

### Chặng 4 — Bàn giao
Chạy skill `verify-change` (G1 → G10, AC → bằng chứng), cập nhật `TRUY-VET-AC.md`, `docs/tien-do.md`, `docs/operations/local-development.md` (biến môi trường mới), commit, push, mở PR vào `dev`. Gộp luôn việc nhỏ chờ gộp (gồm sửa Q-012 ngày 01/11).

## 5. Rủi ro còn lại

| Rủi ro | Giảm thiểu |
|---|---|
| XSS dùng access token trong ≤ 15 phút | Token chỉ ở bộ nhớ, TTL ngắn, `helmet`; refresh cookie HttpOnly nên XSS không lấy được |
| Hai tab F5 cùng lúc bị đăng xuất oan (reuse detection) | Đã chấp nhận (01/11); single-flight xử lý được trong cùng tab; nếu phiền thì thêm khoảng ân hạn vài giây ở chặng sau |
| Refresh cookie bị CSRF | `SameSite=Strict`; thêm nữa, refresh chỉ xoay token, kẻ tấn công không đọc được phản hồi (không CORS) |
| Bảng token phình ra theo thời gian | Chưa đo; thêm dọn dẹp khi có số liệu (rules.md: không tối ưu khi chưa đo) |
| Thầy chọn cookie hoàn toàn (Q-N05) | Ghi nhận ở chặng 0; ước tính sửa 1 → 2 ngày |

## 6. Ngoài phạm vi
`passport`, CORS, CSP riêng, danh sách phiên đang đăng nhập trên giao diện, thiết bị tin cậy, đưa danh sách thu hồi access token xuống CSDL (chỉ 15 phút rủi ro nên bỏ qua).
