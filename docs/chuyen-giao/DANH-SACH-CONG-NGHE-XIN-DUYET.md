# Danh sách công nghệ xin giảng viên duyệt (dự án PremixTrack mới)

Ngày lập: 15/10/2026 · Người lập: chủ dự án (agent hỗ trợ tổng hợp)
Nguồn: `package.json` của `Premix_GE/server` và `Premix_GE/client` (đọc ngày 15/10/2026), máy dev (Node.js 24.18, npm 11.16, SQL Server Express 2022).
Căn cứ khung: `.skill/Architechture.md` (AR), `.skill/skill.md` mục 2 (SK — "không thêm dependency chưa được duyệt", "đề xuất tối đa 2 phương án").

Cách dùng: gửi thầy mục 1–3 (hoặc tin nhắn mẫu ở mục 5); thầy duyệt dòng nào thì ghi `Đã duyệt` + ngày ở cột cuối.

---

## 1. Công nghệ theo khung bắt buộc (xin thầy xác nhận đã dùng đúng)

| # | Thành phần | Công nghệ, phiên bản | Theo khung | Ghi chú | Thầy duyệt |
|---|---|---|---|---|---|
| 1 | Ngôn ngữ, framework backend | **NestJS 12**, TypeScript 6, Node.js 24 | AR "NestJS" | | |
| 2 | Hệ quản trị CSDL | **SQL Server 2022 Express**, compatibility level 150 (= mức 2019) | AR "SQL Server 2019" | Xem câu hỏi Q-N03 ở mục 4 | |
| 3 | ORM | **TypeORM 1.1** (`@nestjs/typeorm`) | AR "Type ORM" | Dùng để kết nối; mọi thao tác dữ liệu gọi stored procedure qua driver `mssql 12` | |
| 4 | Thao tác dữ liệu | **Stored procedure** có TRY/CATCH, transaction | AR | Ranh giới công thức: câu hỏi Q-N02 (gửi riêng) | |
| 5 | Giao diện | **React 19** + **Tailwind CSS 4** (Vite 8) | AR "Tailwind css" | | |
| 6 | Kiến trúc | **Clean Architecture 3 lớp** Controller → Service (có `domain/`) → Repository | AR "Clean Architecture" | Theo mô hình Route → Controller → Service bài giảng Chương 4 | |

## 2. Thư viện thêm, xin thầy duyệt

### 2.1. Backend

| # | Thư viện | Dùng để | Lý do chọn | Thầy duyệt |
|---|---|---|---|---|
| 7 | `@nestjs/jwt` | Tạo, kiểm token đăng nhập (JWT Bearer) | Thư viện chính thức của NestJS | |
| 8 | `bcryptjs 3` | Băm mật khẩu | SK §5 "hash bằng thuật toán password hashing"; bản JS thuần, không cần biên dịch trên Windows | |
| 9 | `class-validator`, `class-transformer` | Kiểm dữ liệu vào bằng DTO + `ValidationPipe` | Cách chuẩn của NestJS; theo bài giảng Chương 5 (Middleware Validation) | |
| 10 | `@nestjs/swagger` | Sinh tài liệu API OpenAPI tại `/api/docs` | Theo mẫu Swagger của thầy; sinh từ code nên luôn khớp | |
| 11 | `helmet 8` | Thêm security headers | SK §5 "security headers" | |
| 12 | `multer 2` | Nhận file Excel tải lên | Mặc định của NestJS (`FileInterceptor`) | |
| 13 | `xlsx 0.20.3` (SheetJS, cài từ `cdn.sheetjs.com`) | Đọc 7 loại file Excel nguồn (Master, On Hand, Movement, PO Pending, POR, TO, Forecast); ghi file Excel xuất: Đề nghị mua (server, đã có); đề xuất 14/11/2026: Excel vị thế và kế hoạch giao dựng ở trình duyệt, cùng bản 0.20.3, chỉ tải khi bấm nút (US-POS-03, US-DEL-01) | Đề tài nạp dữ liệu từ file ERP; bộ đọc đã chạy ở dự án cũ | R1 chủ dự án chốt 28/10/2026: dùng bản mới từ CDN SheetJS, chờ thầy (Q-056) |
| 14 | `@nestjs/config` | Đọc cấu hình từ `.env` (chuỗi kết nối, JWT secret) | Không ghi bí mật vào code (SK §4, §5) | |

### 2.2. Frontend

| # | Thư viện | Dùng để | Lý do chọn | Thầy duyệt |
|---|---|---|---|---|
| 15 | `react-router-dom 7` | Điều hướng giữa các màn hình | Chuẩn của React | |
| 16 | ~~`axios`~~ | (không cài) Client gọi API bằng `fetch` qua `apiRequest`, gắn token và xử lý lỗi một chỗ | Đã kiểm `client/package.json` 28/10/2026: không có `axios`; bỏ khỏi danh sách | Không cần duyệt |
| 17 | ~~`@tanstack/react-query 5`~~ | (không cài) | R2 chủ dự án chốt 28/10/2026: bỏ (mục 3) | Chờ thầy (Q-057) |
| 18 | `lucide-react` | Bộ biểu tượng | Nhẹ, đồng bộ với Tailwind | |
| 23 | `recharts 3.10.1` (ghim đúng bản, giấy phép MIT), kèm peer `react-is` cùng bản React 19 | Biểu đồ của trang Báo cáo (Gói module M15: cột chồng, đường) | **Bổ sung 20/11/2026, chủ dự án chốt dùng Recharts** (BR-74 → BR-80). **Lý do:** thành phần React khai báo, hợp React 19 (peer `^19.0.0`); vẽ SVG nên đổi màu theo lớp `dark` và biến màu của `brand.css`; có sẵn chú giải, chú thích khi rê chuột, lớp hỗ trợ bàn phím và trình đọc màn hình (`accessibilityLayer`). Chọn 3.10.1 (phát hành 25/07/2026) thay 3.11.0 (17/11/2026, mới 3 ngày) để dùng bản đã chạy ổn định. **Chi phí:** kéo theo `@reduxjs/toolkit`, `react-redux`, `immer`, `victory-vendor` (d3); chỉ tải ở trang Báo cáo bằng `React.lazy` để trang khác không nặng thêm. **Rủi ro:** tăng kích thước gói, lỗ hổng ở thư viện phụ thuộc (`npm audit` trong CI cảnh báo). **Rollback:** biểu đồ chỉ nằm trong thành phần bọc ở `client/src/reports/charts/`; bảng số liệu là nguồn chính, biểu đồ chỉ minh họa, nên gỡ thư viện (`npm uninstall recharts react-is`, bỏ thành phần bọc) thì trang vẫn dùng được. **Phương án khác (SK §2):** tự vẽ SVG, không thêm thư viện, nhưng phải tự làm trục, chú giải, chú thích, a11y, không kịp hạn 27/11/2026 | Chờ thầy |

### 2.3. Công cụ phát triển (không chạy trên bản triển khai)

| # | Công cụ | Dùng để | Thầy duyệt |
|---|---|---|---|
| 19 | `vitest 4`, `supertest` | Kiểm thử đơn vị (hàm `domain/`) và kiểm thử API | |
| 20 | `oxlint`, `prettier` | Kiểm lỗi cú pháp, định dạng code | |
| 21 | `@nestjs/cli`, `vite`, `typescript` | Biên dịch, chạy dev | |
| 22 | **GitHub Actions** (`.github/workflows/ci.yml`) | Tự chạy build, kiểm thử đơn vị/API (`npm test`, gồm test tĩnh quét bí mật) và `oxlint` mỗi khi mở Pull Request vào nhánh `dev`, Node 24; `npm audit --audit-level=high` chỉ cảnh báo, không chặn merge. Lý do: mỗi bước làm trên nhánh riêng + PR, chủ dự án xem kết quả kiểm tra trước khi merge mà không phải tự chạy lại; dịch vụ có sẵn của GitHub, không cài thêm thư viện vào code, miễn phí trong hạn mức của repo private. Không chạy kiểm thử CSDL (CI không có SQL Server), không dùng secret. Không dùng công cụ quét bí mật bên ngoài (gitleaks) và không đo coverage (`@vitest/coverage-v8`), vì chưa có trong danh sách. Gỡ bỏ: xóa thư mục `.github/` | Chủ dự án duyệt 17/10/2026 ("ok, duyệt qua phiên mới Thêm quy trình PR + CI cho PremixTrack V3"); chờ thầy |

## 3. Điểm cần thầy cho ý kiến

| # | Vấn đề | Phương án (tối đa 2, theo SK §2) | Em đề xuất |
|---|---|---|---|
| R1 | **`xlsx 0.18.5` trên npm là bản cuối, có lỗ hổng đã công bố** (prototype pollution, ReDoS); bản sửa của SheetJS chỉ phát hành qua CDN riêng, không qua npm | (a) Cài SheetJS bản mới từ CDN chính thức của SheetJS · (b) Đổi sang `exceljs` (có trên npm, còn bảo trì) | (a): giữ được bộ đọc đã chạy, chỉ đổi nguồn cài; chỉ đọc file do người dùng nội bộ tải lên, có giới hạn dung lượng. **Chủ dự án chốt (a) 28/10/2026, chờ thầy** (Q-056); hiện dùng `xlsx` 0.20.3 |
| R2 | `@tanstack/react-query` mới dùng 1 chỗ | (a) Dùng thống nhất cho mọi màn hình · (b) Bỏ, chỉ dùng `axios` | (b) cho gọn, trừ khi thầy muốn minh họa cache phía client. **Chủ dự án chốt (b) 28/10/2026, chờ thầy** (Q-057). Thực tế V3 không cài cả react-query lẫn `axios` (dùng `fetch`) nên R2 không còn hiệu lực |

**Thư viện đã cài nhưng không dùng — em sẽ gỡ (không cần duyệt):** `bcrypt` (trùng `bcryptjs`), `passport`, `passport-jwt`, `@nestjs/passport` (xác thực đã làm bằng `@nestjs/jwt`), `clsx`, `tailwind-merge`.

## 4. Câu hỏi kèm theo về công nghệ

| Mã | Câu hỏi | Ảnh hưởng |
|---|---|---|
| Q-N03 | **Chủ dự án chốt (a) 28/10/2026, chờ thầy (Q-054).** Máy em cài SQL Server **2022 Express**, đặt compatibility level **150** (tương đương 2019) và không dùng hàm riêng của 2022. Thầy chấp nhận cách này, hay bắt buộc cài đúng bản 2019? | CSDL, cài đặt máy chấm |
| Q-N04 | **Chủ dự án chốt (a) giữ đúng gói 28/10/2026, chờ thầy (Q-055).** Gói phản hồi API `{ success, message, data, meta }` theo mẫu Swagger của thầy là bắt buộc hay tham khảo? (em đang làm theo mẫu) | Toàn bộ API, giao diện |
| Q-N05 | **Đã chốt: chủ dự án 01/11/2026 (Q-012) chọn Hybrid và báo giảng viên đã chốt đúng phương án này (chưa có văn bản; không cần gửi nữa).** Hybrid: access token Bearer 15 phút trong bộ nhớ + refresh token cookie HttpOnly 7 ngày, xoay vòng, không thêm thư viện (không `passport`, không `cookie-parser`); làm trước khi thầy trả lời, nếu thầy chọn cookie hoàn toàn thì sửa 1 đến 2 ngày. Câu gốc: đăng nhập dùng **JWT Bearer** (gửi token trong header, như mẫu Swagger) hay **cookie HttpOnly**? Em đang dùng JWT Bearer, quyền đọc lại từ CSDL mỗi request | Xác thực, bảo mật |
| Q-N02 | **Chủ dự án chốt (a) 28/10/2026, chờ thầy (Q-053).** (gửi riêng) SELECT có bắt buộc qua stored procedure không; công thức nghiệp vụ đặt ở lớp `domain/` TypeScript có được không | Toàn bộ tầng dữ liệu |

## 5. Tin nhắn mẫu gửi thầy

> Thưa thầy, em gửi thầy danh sách công nghệ của đồ án PremixTrack để xin thầy duyệt trước khi làm tiếp.
>
> **Theo khung của thầy:** NestJS 12 (TypeScript), SQL Server + TypeORM, mọi thao tác dữ liệu qua stored procedure có TRY/CATCH và transaction, React 19 + Tailwind CSS 4, Clean Architecture 3 lớp Controller → Service → Repository.
>
> **Thư viện thêm:** @nestjs/jwt (đăng nhập JWT), bcryptjs (băm mật khẩu), class-validator (kiểm dữ liệu vào), @nestjs/swagger (tài liệu API), helmet (security headers), multer (tải file), xlsx (đọc file Excel ERP), @nestjs/config (đọc cấu hình .env); giao diện: react-router-dom, axios, lucide-react; kiểm thử: vitest, supertest.
>
> **Em xin ý kiến thầy 3 điểm:**
> 1. Em cài SQL Server 2022 nhưng đặt compatibility level 150 (tương đương 2019). Thầy chấp nhận được không, hay em phải cài đúng bản 2019?
> 2. Đăng nhập em dùng JWT Bearer theo mẫu Swagger của thầy. Thầy có yêu cầu dùng cookie HttpOnly không?
> 3. Thư viện đọc Excel `xlsx` bản trên npm có lỗ hổng đã công bố. Em định cài bản mới từ trang chính thức của SheetJS, hoặc đổi sang `exceljs`. Thầy thấy cách nào phù hợp?
>
> Em cảm ơn thầy.
