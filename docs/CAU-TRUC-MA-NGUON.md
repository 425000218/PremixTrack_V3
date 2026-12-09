# Cấu trúc mã nguồn PremixTrack bản 3

> Tài liệu cho người đọc mã: thư mục nào chứa gì, một yêu cầu HTTP đi qua những lớp nào, API có những route nào.
> Số liệu đếm ngày 06/12/2026 ở commit `98bcec0` (nhánh `dev`). Số route đếm bằng quét decorator `@Controller` và `@Get/@Post/@Put/@Patch/@Delete` trong `server/src/**/*.controller.ts` (99 route); số ca test lấy từ `npm test` ở `server/`.

---

## 1. Cây thư mục tổng thể

Dự án là **một repository, hai ứng dụng** (`server/` và `client/`) cộng CSDL và tài liệu. Hai ứng dụng có `package.json` riêng, không dùng npm workspaces; `package.json` ở gốc chỉ có lệnh chạy chung.

```
PremixTrack_V3/
├── server/                    Backend NestJS (API, nghiệp vụ, gọi stored procedure)
│   ├── src/
│   │   ├── main.ts, app.setup.ts, app.module.ts
│   │   ├── common/            Dùng chung: lỗi nghiệp vụ, gói phản hồi, bộ lọc lỗi, log truy cập, phân trang, "hôm nay", ghi nhật ký, cache đọc
│   │   ├── config/            Đọc biến môi trường (.env)
│   │   ├── database/          Kết nối SQL Server (TypeORM DataSource + mssql) và ProcedureService
│   │   ├── cli/               Lệnh dòng lệnh: create-admin (tạo ADMIN đầu tiên)
│   │   ├── web/               Phục vụ giao diện đã build (khi triển khai một cổng)
│   │   └── modules/           16 module nghiệp vụ (mục 3)
│   ├── tests/
│   │   ├── unit/              189 file: domain, khung kiến trúc, quét SQL, quét bí mật, baseline schema
│   │   ├── e2e/               30 file: gọi API qua Supertest với kho giả, không cần SQL Server
│   │   ├── db/                30 file: chạy stored procedure thật, ghi trong transaction rồi hoàn tác (cần SQL Server)
│   │   ├── fixtures/          Đáp án tính tay (position-expected.json, suggest-deliveries-expected.json), dữ liệu quyền
│   │   └── support/           Kho giả, bảng tính giả dùng chung giữa các test
│   ├── .env.example           Mẫu cấu hình (chép thành .env, không commit .env)
│   └── package.json, nest-cli.json, tsconfig*.json, vitest.config.ts
├── client/                    Giao diện React 19 + Vite + Tailwind 4
│   ├── src/                   Theo màn hình (mục 6)
│   ├── public/                Biểu tượng, phông Roboto tự lưu, logo
│   └── package.json, vite.config.ts, tsconfig*.json
├── database/                  Mọi thứ về SQL Server (xem docs/THIET-KE-CSDL.md)
│   ├── schema/                PremixTrack_V3_Schema.sql (28 bảng) + PremixTrack_V3_ERD.mermaid
│   ├── seed/                  01_cfg_System.sql, 02_sys_Role.sql (tham số mặc định, vai trò, quyền)
│   ├── procedures/            97 stored procedure ở 24 thư mục theo module + _types/ (17 kiểu bảng)
│   ├── migrations/            001 → 012: chỉ để nâng cấp DB đã dựng từ bản cũ (dựng mới không chạy)
│   ├── scripts/               run-sql.ps1 (chạy SQL bằng sqlcmd -f 65001), 01_create_app_login.sql, gen-data-dictionary.mjs
│   └── baseline.json          Số CHECK / FK / UNIQUE và danh sách cột để test so với schema
├── docs/                      Tài liệu (mục 7)
├── .github/workflows/         CI (build, test, lint), kiểm Docker, deploy
├── Dockerfile, docker-compose.yml   Đóng gói app (API + giao diện) thành một image; không chứa SQL Server
├── package.json               Lệnh chung: install:all, build, test, test:db, dev:server, dev:client
└── README.md, AGENTS.md, CLAUDE.md, .agent/, .skill/, .claude/   (hai dòng cuối mục 7)
```

---

## 2. Kiến trúc ba lớp (Clean Architecture)

Khung bắt buộc của giảng viên (`.skill/Architechture.md`): NestJS, SQL Server thao tác qua stored procedure (TypeORM giữ kết nối), Clean Architecture. Mỗi module nghiệp vụ tách ba lớp; mũi tên là hướng phụ thuộc:

```mermaid
flowchart LR
    C["Lớp 1: Controller<br/>controllers/, dto/<br/>route, kiểm dữ liệu vào, Guard quyền, Swagger"]
    S["Lớp 2: Service<br/>services/, domain/, ports.ts<br/>một use case một service; domain = hàm thuần"]
    R["Lớp 3: Repository<br/>repositories/, infrastructure/<br/>EXEC dbo.usp_... qua ProcedureService"]
    DB[("SQL Server<br/>stored procedure")]
    C --> S
    R -. "implements ports.ts" .-> S
    R --> DB
```

| Lớp | Thư mục trong module | Được làm | Không được làm |
|---|---|---|---|
| 1. Controller | `controllers/`, `dto/` | Khai route, DTO + `class-validator`, `@RequirePermission(...)`, gọi đúng một service, bọc kết quả vào gói phản hồi | Gọi repository, viết SQL, chứa quy tắc nghiệp vụ |
| 2. Service | `services/`, `domain/`, `ports.ts` | Điều phối một use case, kiểm phạm vi nhà máy, gọi hàm `domain/`, gọi repository qua **interface** ở `ports.ts` | Biết `mssql`, TypeORM hay tên stored procedure |
| `domain/` (trong lớp 2) | `domain/*.ts` | Hàm thuần: công thức vị thế, mức cảnh báo, dự phóng, kiểm dữ liệu | Import NestJS, TypeORM, `mssql`, `xlsx`, React, `process.env`; gọi giờ hệ thống ("hôm nay" là tham số) |
| 3. Repository | `repositories/`, `infrastructure/` | Gọi `ProcedureService` (`EXEC dbo.usp_<Module>_<HànhĐộng>`), đọc Excel, JWT, bcrypt | Chứa công thức nghiệp vụ |

Hướng phụ thuộc là Controller → Service ← Repository: service khai báo interface (`ports.ts`), repository hiện thực nó, Nest nối hai bên bằng token (ví dụ `BLOCK_REPOSITORY`). Test `server/tests/unit/architecture.test.ts` kiểm các ràng buộc import của `domain/`. Công thức chỉ nằm ở `domain/` (SQL chỉ trả dữ liệu thô, giao diện không tính lại).

### 2.1. Đường đi của một request (ví dụ: khóa hàng `POST /api/v1/blocks`)

```mermaid
sequenceDiagram
    participant FE as Client (BlocksPage)
    participant CT as BlocksController
    participant SV as CreateBlockService
    participant DM as domain/blockRules.ts
    participant RP as SqlBlockRepository
    participant DB as usp_Block_Create
    FE->>CT: POST /api/v1/blocks {factoryId, materialId, blockedKg, startDate}
    Note over CT: AuthGuard (JWT) + @RequirePermission('block.create'), quyền đọc từ CSDL mỗi request
    CT->>SV: execute({ user, ipAddress, ...body })
    SV->>DM: parseNewBlock(body) kiểm dữ liệu, làm tròn
    SV->>SV: canAccessFactory(user, factoryId) → 403 nếu ngoài phạm vi nhà máy
    SV->>RP: blocks.create(block, actor)   [qua interface ở ports.ts]
    RP->>DB: EXEC dbo.usp_Block_Create (tham số khai kiểu)
    Note over DB: một transaction: kiểm tổng khóa ≤ SOH (UPDLOCK, HOLDLOCK), ghi lệnh khóa + nhật ký, lỗi nghiệp vụ thì THROW 504xx
    DB-->>RP: BlockID
    RP-->>SV: BlockID → findById (usp_Block_List)
    SV-->>CT: BlockView
    CT-->>FE: 201 { success, message: "Đã khóa hàng", data }
```

Các file thật của đường đi trên: [`blocks.controller.ts`](../server/src/modules/blocks/controllers/blocks.controller.ts), [`create-block.service.ts`](../server/src/modules/blocks/services/create-block.service.ts), [`blockRules.ts`](../server/src/modules/blocks/domain/blockRules.ts), [`sql-block.repository.ts`](../server/src/modules/blocks/repositories/sql-block.repository.ts), [`usp_Block_Create.sql`](../database/procedures/block/usp_Block_Create.sql), và khuôn gọi SP ở [`procedure.service.ts`](../server/src/database/procedure.service.ts) (chỉ nhận tên dạng `usp_<Module>_<HànhĐộng>`).

Lỗi nghiệp vụ đi ngược lại: stored procedure `THROW 50400/50401/50403/50404/50409` → `HttpExceptionFilter` (`server/src/common/http/http-exception.filter.ts`) đổi thành HTTP 400/401/403/404/409 trong cùng gói phản hồi; lỗi 500 không lộ chi tiết SQL.

### 2.2. Thư mục dùng chung

| Thư mục | Nội dung |
|---|---|
| `server/src/common/errors.ts` | Các lớp lỗi nghiệp vụ (`ValidationError`, `ForbiddenError`…), `domain/` được phép import |
| `server/src/common/http/` | Gói phản hồi `{ success, message, data }`, bộ lọc lỗi, log truy cập, kiểm dữ liệu, Swagger, tải file Excel |
| `server/src/common/pagination/` | Phân trang, sắp xếp, tìm kiếm dùng chung cho mọi danh sách (tất cả / 10 / 20 / 50 dòng) |
| `server/src/common/time/` | Hàm "hôm nay" duy nhất theo `APP_TIMEZONE`, định dạng ngày giờ |
| `server/src/common/audit/` | Ghi nhật ký thao tác (`usp_Audit_Write`) |
| `server/src/common/cache/` | Cache kết quả đọc ngắn hạn, xóa sau mọi request ghi |
| `server/src/database/` | Kết nối, `ProcedureService` (khai kiểu tham số, table-valued parameter, transaction) |
| `server/src/config/` | Đọc và kiểm biến môi trường |

---

## 3. Các module backend

16 module trong `server/src/modules/` (ghép vào `AppModule`), mỗi module theo ba lớp ở mục 2. Cột "F" là mã nhóm chức năng trong đặc tả mục 4; cột "Gói module" là file mô tả chi tiết ở `docs/modules/`.

| Module | F | Trách nhiệm | Route | Gói module |
|---|---|---|---|---|
| `auth` | F01 | Đăng nhập, refresh token, đổi mật khẩu; tài khoản (tạo, sửa, gán nhà máy, đặt lại mật khẩu, xóa); vai trò và quyền động; Guard quyền | 16 | M01 |
| `audit` | F01c | Xem nhật ký thao tác (ghi nhật ký dùng `common/audit`) | 1 | M09 |
| `master-data` | F02 | Xem nhà máy, nguyên liệu, NCC, cặp nhà máy–nguyên liệu; sửa thuộc tính riêng, tên viết tắt NCC, theo dõi cặp; cấu hình chung; ngưỡng theo cặp | 14 | M02 |
| `import` | F03 | Nạp Master Data, bộ 5 file ngày chốt (tải lên, thư mục, ERP giả lập), Forecast, chọn file chốt dự báo; xem trước, lịch sử, cảnh báo chất lượng | 19 | M03 |
| `position` | F04 | Bảng vị thế, chi tiết cặp, dự phóng 28 ngày, đề xuất lịch giao, gợi ý mua, xuất Excel (lõi tính toán ở `domain/`) | 5 | M04 |
| `demand-override` | F04b | Nhu cầu tháng sửa tay (chỉ thêm dòng) | 3 | M04 |
| `dashboard` | F05 | Tổng hợp theo mức cảnh báo, cặp khẩn | 1 | M05 |
| `blocks` | F06 | Khóa, mở khóa hàng, danh sách, tổng hợp | 4 | M06 |
| `delivery-plan` | F07 | Lưới kế hoạch giao theo tuần, đối chiếu đã nhận, đề xuất, chụp lịch | 5 | M07 |
| `purchase-request` | F08 | Gợi ý mua, đề nghị mua, xuất Excel, đổi trạng thái; danh sách cần mua | 10 | M08 |
| `transfer` | — | Tra cứu Điều chuyển nội bộ (TO) đọc từ file ERP | 2 | M10 |
| `transfer-request` | F09 | Đề nghị điều chuyển giữa nhà máy, khớp với TO, Đồng ý tạo TO (ghi sang ERP giả lập), chuyển hàng chủ động | 10 | M14 |
| `reports` | F10 | 5 báo cáo: R1 Lịch nhập, R2 Nhập theo NCC, R3 Tiêu hao, R4 Biến động dự báo, R5 Theo dõi PO | 6 | M15 |
| `data-freshness` | — | Cảnh báo dữ liệu cũ (thanh cảnh báo ở giao diện) | 1 | M11 |
| `nav-counts` | — | Số đếm hiển thị trên menu | 1 | — |
| `health` | — | Kiểm tra sức khỏe (`/health`), gọi SP kiểm kết nối DB | 1 | — |

Tổng: **99 route**. Mỗi module có thư mục `controllers/`, `services/`, `repositories/`, `dto/`, file `ports.ts` và `<tên>.module.ts`; `domain/` có ở module có công thức hoặc quy tắc (riêng `position/domain` có 14 file, `import/domain` 17 file, chép và mở rộng từ bản FE kèm test).

Ngoài các module nghiệp vụ, `server/src/cli/create-admin.ts` là lệnh tạo tài khoản `ADMIN` đầu tiên (gọi `usp_Auth_CreateInitialAdmin`, chỉ chạy được khi chưa có ADMIN đang hoạt động).

---

## 4. Danh sách route API

Mọi route có tiền tố **`/api/v1`**. Tài liệu Swagger tương tác ở `/api/docs` (Basic Auth bằng tài khoản ứng dụng có quyền `api-docs.view`, áp dụng mọi môi trường). Gói phản hồi chung `{ success, message, data }`; danh sách trả thêm thông tin phân trang. Cột "Quyền": `@RequirePermission` của route đó (ma trận vai trò–quyền ở [`docs/domain/roles-permissions.md`](domain/roles-permissions.md)); "(công khai)" là không cần đăng nhập, "(chỉ cần đăng nhập)" là mọi tài khoản đã đăng nhập (các route tra cứu danh mục, quyết định A5 của đặc tả). Ngoài quyền, server luôn lọc theo **phạm vi nhà máy** của tài khoản (vai trò `ASSIGNED` chỉ thấy nhà máy được gán).

#### `audit` (nhật ký): 1 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/audit-logs` | `audit.view` |

#### `auth` (đăng nhập, tài khoản, vai trò): 16 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| POST | `/auth/login` | (công khai) |
| POST | `/auth/refresh` | (công khai) |
| POST | `/auth/logout` | (công khai) |
| GET | `/auth/me` | (chỉ cần đăng nhập) |
| POST | `/auth/change-password` | (chỉ cần đăng nhập) |
| GET | `/roles` | `role.view` hoặc `user.view` |
| GET | `/permissions` | `role.view` |
| POST | `/roles` | `role.manage` |
| PUT | `/roles/:code` | `role.manage` |
| DELETE | `/roles/:code` | `role.manage` |
| GET | `/users` | `user.view` |
| POST | `/users` | `user.create` |
| PUT | `/users/:id` | `user.update` |
| PUT | `/users/:id/factories` | `user.update` |
| PUT | `/users/:id/password` | `user.update` |
| DELETE | `/users/:id` | `user.delete` |

#### `blocks` (tồn bị khóa): 4 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/blocks` | `block.view` |
| GET | `/blocks/summary` | `block.view` |
| POST | `/blocks` | `block.create` |
| POST | `/blocks/:id/release` | `block.release` |

#### `dashboard`: 1 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/dashboard/summary` | `dashboard.view` |

#### `data-freshness`: 1 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/data-freshness` | `dashboard.view` hoặc `position.view` |

#### `delivery-plan` (kế hoạch giao): 5 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/delivery-plans` | `delivery-plan.view` |
| GET | `/delivery-plans/po-options` | `delivery-plan.view` |
| GET | `/delivery-plans/suggestions` | `delivery-plan.edit` |
| PUT | `/delivery-plans` | `delivery-plan.edit` |
| POST | `/delivery-plans/snapshots` | `delivery-plan.view` |

#### `demand-override` (nhu cầu sửa tay): 3 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/demand-overrides` | `position.view` |
| GET | `/demand-overrides/history` | `position.view` |
| POST | `/demand-overrides` | `demand-override.edit` |

#### `health`: 1 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/health` | (công khai) |

#### `import` (nạp dữ liệu): 19 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| POST | `/imports/daily-set/preview` | `import.run` |
| POST | `/imports/daily-set` | `import.run` |
| GET | `/imports/erp/status` | `import.run` |
| POST | `/imports/erp/daily-set/preview` | `import.run` |
| POST | `/imports/erp/daily-set` | `import.run` |
| GET | `/imports/folder/dates` | `import.run` |
| POST | `/imports/folder/daily-set/preview` | `import.run` |
| POST | `/imports/folder/daily-set` | `import.run` |
| POST | `/imports/forecast/preview` | `import.run` |
| POST | `/imports/forecast` | `import.run` |
| GET | `/imports/forecast/versions` | `import.view` |
| GET | `/imports/forecast/selections` | `import.view` |
| PUT | `/imports/forecast/selection` | `import.run` |
| GET | `/imports` | `import.view` |
| GET | `/imports/:batch` | `import.view` |
| GET | `/imports/:batch/file` | `import.view` |
| GET | `/imports/:batch/content` | `import.view` |
| POST | `/imports/master-data/preview` | `import.run` |
| POST | `/imports/master-data` | `import.run` |

#### `master-data` (danh mục, cấu hình): 14 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/config/system` | (chỉ cần đăng nhập) |
| PUT | `/config/system` | `system-config.edit` |
| GET | `/config/thresholds` | (chỉ cần đăng nhập) |
| PUT | `/config/thresholds/:factoryId/:materialId` | `threshold.edit` |
| DELETE | `/config/thresholds/:factoryId/:materialId` | `threshold.edit` |
| GET | `/factories` | (chỉ cần đăng nhập) |
| GET | `/factory-materials` | (chỉ cần đăng nhập) |
| PUT | `/factory-materials/:factoryId/:materialId/tracking` | `factory-material.edit` |
| GET | `/materials` | (chỉ cần đăng nhập) |
| GET | `/materials/categories` | (chỉ cần đăng nhập) |
| PUT | `/materials/:id` | `material.edit` |
| GET | `/suppliers` | (chỉ cần đăng nhập) |
| PUT | `/suppliers/:id` | `supplier.edit` |
| PATCH | `/suppliers/:id/short-name` | `supplier.edit` |

#### `nav-counts`: 1 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/nav-counts` | (chỉ cần đăng nhập) |

#### `position` (vị thế): 5 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/position` | `position.view` |
| GET | `/position/export` | `position.view` |
| GET | `/position/summary` | `position.view` |
| GET | `/position/detail` | `position.view` |
| GET | `/position/snapshot-dates` | (chỉ cần đăng nhập) |

#### `purchase-request` (đề nghị mua, danh sách cần mua): 10 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/purchase-needs` | `purchase-need.view` |
| POST | `/purchase-needs` | `purchase-need.edit` |
| PUT | `/purchase-needs/:id/status` | `purchase-need.edit` |
| GET | `/purchase-requests/suggestions` | `purchase-request.view` |
| GET | `/purchase-requests` | `purchase-request.view` |
| POST | `/purchase-requests` | `purchase-request.create` |
| GET | `/purchase-requests/:id/erp` | `purchase-request.view` |
| POST | `/purchase-requests/:id/erp` | `purchase-request.create` |
| PUT | `/purchase-requests/:id/status` | `purchase-request.status` |
| POST | `/purchase-requests/export` | `purchase-request.export` |

#### `reports` (báo cáo): 6 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/reports/forecast-changes` | `report.view` |
| GET | `/reports/material-consumption` | `report.view` |
| GET | `/reports/po-tracking` | `report.view` |
| GET | `/reports/po-tracking/suppliers` | `report.view` |
| GET | `/reports/inbound-schedule` | `report.view` |
| GET | `/reports/supplier-receipts` | `report.view` |

#### `transfer` (tra cứu TO): 2 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/transfers` | `transfer.view` |
| GET | `/transfers/:transferNumber` | `transfer.view` |

#### `transfer-request` (đề nghị điều chuyển): 10 route

| Method | Đường dẫn (sau `/api/v1`) | Quyền |
|---|---|---|
| GET | `/transfer-requests/suggestions` | `transfer-request.create` |
| GET | `/transfer-requests` | `transfer-request.view` |
| POST | `/transfer-requests` | `transfer-request.create` |
| GET | `/transfer-requests/manual-options` | `transfer-request.create` |
| POST | `/transfer-requests/manual` | `transfer-request.create` |
| POST | `/transfer-requests/export` | `transfer-request.export` |
| GET | `/transfer-requests/:id/match-candidates` | `transfer-request.view` |
| GET | `/transfer-requests/:id/timeline` | `transfer-request.view` |
| POST | `/transfer-requests/:id/approve` | `transfer-request.status` |
| PUT | `/transfer-requests/:id/status` | `transfer-request.status` |

---

## 5. Kiểm thử

`npm test` ở `server/` chạy nhóm `unit` (219 file gồm 189 file unit và 30 file e2e, **5474 ca** đạt, đếm ngày 06/12/2026): domain bằng đáp án tính tay, test e2e gọi API qua Supertest với kho giả (không cần SQL Server), test tĩnh quét SQL (`sqlGuards.test.ts`: không `RAISERROR`, không hàm SQL Server 2022, không công thức nghiệp vụ trong SP), test kiến trúc (`architecture.test.ts`), test quét bí mật (`noSecretsInRepo.test.ts`) và test so schema với `database/baseline.json` (`schemaBaseline.test.ts`). `npm run test:db` chạy 30 file test **trên SQL Server thật** (stored procedure, ràng buộc), ghi trong transaction rồi hoàn tác; cần login riêng `DB_TEST_USER` (xem `README.md`). Client không có bộ test riêng: logic thuần của giao diện (các file `xxxLogic.ts`…) được import và kiểm ngay trong test của `server/tests/unit`; phần còn lại kiểm bằng `npm run build` (`tsc -b && vite build`).

---

## 6. Giao diện `client/src`

React 19 + Vite + Tailwind 4, gọi API qua `/api/v1` (Vite chuyển `/api` sang cổng 3000 khi chạy dev). Mã nguồn tổ chức **theo màn hình** (mỗi thư mục là một khu chức năng, gồm trang, hộp thoại, hàm API và logic thuần của màn đó):

| Thư mục | Màn hình / vai trò | Route giao diện | Quyền menu |
|---|---|---|---|
| `home/`, `layout/` | Trang cá nhân, khung ứng dụng: thanh bên, breadcrumb, tìm nhanh, menu người dùng | `/home` | — |
| `dashboard/` | Bảng điều khiển (F05) | `/` | `dashboard.view` |
| `position/` | Bảng vị thế, chi tiết cặp, dự phóng, nhu cầu sửa tay, chuyển hàng (F04) | `/position`, `/position/detail` | `position.view` |
| `blocks/` | Tồn bị khóa (F06) | `/blocks` | `block.view` |
| `delivery-plans/` | Kế hoạch giao theo tuần/tháng, chụp lịch gửi NCC (F07) | `/delivery-plans` | `delivery-plan.view` |
| `purchase-requests/` | Gợi ý, đề nghị mua, danh sách cần mua (F08) | `/purchase-requests` | `purchase-request.view` |
| `transfers/` | Tra cứu TO và Đề nghị điều chuyển (F09) | `/transfers`, `/transfers/:transferNumber` | `transfer.view` |
| `reports/` | Báo cáo R1 → R5 (F10) | `/reports` | `report.view` |
| `catalog/` | Danh mục, cấu hình chung, ngưỡng (F02) | `/catalog` | `catalog.view` |
| `imports/` | Nạp dữ liệu: Master, bộ 5 file ngày chốt, Forecast, lịch sử (F03) | `/imports` | `import.view` |
| `users/`, `roles/`, `audit/` | Tài khoản, phân quyền, nhật ký (F01) | `/users`, `/roles`, `/audit` | `user.view`, `role.view`, `audit.view` |
| `auth/` | Đăng nhập, đổi mật khẩu, phiên | — | — |
| `data-freshness/`, `health/`, `notifications/` | Thanh cảnh báo dữ liệu cũ, thẻ sức khỏe, thông báo | — | — |
| `api/` | Gọi API, làm mới phiên, cache và dữ liệu sống (`useLiveResource`) | — | — |
| `ui/` | Thành phần dùng chung: bảng dữ liệu, hộp thoại, bộ lọc, thẻ, chip mức cảnh báo | — | — |
| `i18n/` | Hai ngôn ngữ VI/EN: từ điển, định dạng số và ngày | — | — |
| `theme/` | Sáng/tối, nhận diện thương hiệu ĐH Lạc Hồng (`brand.css`, `brand.config.ts`) | — | — |

Quy ước trong mỗi thư mục màn hình: `XxxPage.tsx` là trang; `XxxDialog(s).tsx` là hộp thoại; `xxxApi.ts` gọi API; `xxxLogic.ts` / tên động từ-danh từ `.ts` là hàm thuần dễ kiểm tra. Quyền hiển thị menu lấy từ `client/src/layout/menu.ts`; giao diện **chỉ ẩn nút**, quyền thật luôn kiểm ở server.

---

## 7. Thư mục `docs/`

| Đường dẫn | Nội dung |
|---|---|
| `docs/TONG-QUAN.md` | Giới thiệu dự án, chức năng, sơ đồ, hiện trạng (đọc trước) |
| `docs/CAU-TRUC-MA-NGUON.md` | File này |
| `docs/THIET-KE-CSDL.md` | Thiết kế CSDL, từ điển dữ liệu, danh sách stored procedure |
| `docs/chuyen-giao/` | Đặc tả nghiệp vụ (nguồn chính), User Story và AC, truy vết AC → BR → test, danh sách công nghệ, kế hoạch xây lại |
| `docs/domain/` | Quy tắc nghiệp vụ `BR-xx` (nơi duy nhất ghi), vai trò và quyền, thuật ngữ |
| `docs/flows/USER-FLOWS.md` | User Flow dạng sơ đồ |
| `docs/modules/` | Gói module M01 → M15 (I-P-O từng chức năng, SP, quyền, test) |
| `docs/features/` | Đặc tả chức năng F01 → F08 (viết từ bản FE) |
| `docs/operations/` | Chạy máy dev, triển khai, nhật ký triển khai, ERP giả lập |
| `docs/tien-do.md`, `docs/lich-su/`, `docs/open-questions.md`, `docs/plans/` | Tiến độ, lịch sử, câu hỏi chưa chốt, kế hoạch từng task |
| `docs/references/` | Chỗ đặt tài liệu gốc của giảng viên ở máy (hướng dẫn dự án, PDF quy trình 6 bước); không đưa lên repo, xin bản gốc từ giảng viên |

Các file `AGENTS.md`, `CLAUDE.md`, `.agent/`, `.skill/`, `.claude/` là quy trình làm việc với trợ lý lập trình AI và khung bắt buộc của giảng viên (`.skill/skill.md`, `.skill/Architechture.md`); người chỉ build và đọc mã không cần mở.

---

## 8. Quy ước đặt tên

| Đối tượng | Quy ước | Ví dụ |
|---|---|---|
| Thư mục module backend | `kebab-case`, số ít hoặc số nhiều theo chức năng | `delivery-plan`, `purchase-request` |
| File NestJS | `kebab-case` + hậu tố vai trò | `create-block.service.ts`, `blocks.controller.ts`, `sql-block.repository.ts`, `blocks.module.ts` |
| File `domain/` | `camelCase`, hàm thuần | `blockRules.ts`, `calculatePosition.ts` |
| Token tiêm phụ thuộc | `HOA_SNAKE_CASE` ở `ports.ts` | `BLOCK_REPOSITORY` |
| Quyền | `<nhóm>.<hành động>` | `block.create`, `import.run` |
| Route | `kebab-case`, số nhiều, tiền tố `/api/v1` | `/delivery-plans`, `/purchase-needs` |
| Bảng SQL | `<nhóm>_<Tên>` với nhóm `dim`, `fact`, `cfg`, `sys` | `fact_Inventory_SOH` |
| Cột SQL | `PascalCase`; lượng là `*QtyKg` | `SohQtyKg`, `SnapshotDate` |
| Ràng buộc SQL | `PK_`, `FK_`, `UQ_`, `CK_`, `DF_` + tên bảng | `UQ_SOH_Key` |
| Stored procedure | `dbo.usp_<Module>_<HànhĐộng>`, một file một SP | `usp_Block_Create` |
| Kiểu bảng (TVP) | `PascalCase` + `List` | `ImportSohList` |
| Mã quy tắc, câu chuyện | `BR-xx`, `US-<nhóm>-<nn>`, `AC-<US>-<n>` | `BR-28a`, `AC-LOC-02.3` |
| Test | tên ca ghi mã AC khi có | `AC-LOC-02.3: khóa vượt SOH → 400` |
| Nhánh git | `feat/bNN-<mô-tả>`, `chore/<mô-tả>` | `feat/b11-doi-br09a` |
| Biến môi trường | `HOA_SNAKE_CASE`, mẫu ở `server/.env.example` | `DB_HOST`, `JWT_SECRET` |

Ngôn ngữ: mã (tên hàm, biến, bảng, cột) bằng tiếng Anh; chú thích, thông báo cho người dùng, tài liệu bằng tiếng Việt (giao diện có bản tiếng Anh qua `i18n/`).
