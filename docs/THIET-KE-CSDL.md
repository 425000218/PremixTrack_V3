# Thiết kế cơ sở dữ liệu PremixTrack bản 3

> Hệ quản trị: **Microsoft SQL Server 2019 trở lên**, database `PremixTrack_V3`, mức tương thích 150, collation `Vietnamese_100_CI_AS_SC_UTF8`.
> Truy cập dữ liệu: **chỉ qua stored procedure** `dbo.usp_<Module>_<HànhĐộng>` do NestJS gọi bằng `ProcedureService`; không có truy vấn SQL nối chuỗi trong code ứng dụng.
> Số liệu trong tài liệu này đếm ngày 06/12/2026 ở commit `98bcec0` (nhánh `dev`). Các phần có thẻ `BEGIN/END` bên dưới do script sinh, không sửa tay (xem mục 8).

Nguồn chính: `database/schema/PremixTrack_V3_Schema.sql` (schema chuẩn), `database/schema/PremixTrack_V3_ERD.mermaid` (ERD đầy đủ cột), `database/procedures/` (stored procedure), đặc tả nghiệp vụ mục 8 (`docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md`). Quy tắc nghiệp vụ `BR-xx` chỉ ghi ở `docs/domain/business-rules.md`; tài liệu này chỉ dẫn mã.

## 1. Số liệu tổng quan

<!-- BEGIN:thong-ke -->
Số liệu đếm tự động từ `database/schema/PremixTrack_V3_Schema.sql` và `database/procedures/`:

| Mục | Số lượng |
|---|---|
| Bảng | 28 (dim 5, sys 8, cfg 3, fact 12) |
| Cột | 264 |
| Khóa ngoại | 62 |
| Ràng buộc CHECK | 77 |
| Khóa duy nhất (UNIQUE constraint + chỉ mục unique) | 21 |
| Chỉ mục (CREATE INDEX) | 18 |
| Stored procedure `usp_*` | 97 |
| Kiểu bảng (TVP) | 17 |
<!-- END:thong-ke -->

Bảng chia bốn nhóm theo tiền tố:

| Nhóm | Vai trò | Ví dụ |
|---|---|---|
| `dim_` | Danh mục, nạp từ file Master Data (nhà máy, nguyên liệu, nhà cung cấp, cặp nhà máy–nguyên liệu) | `dim_Factory`, `dim_Material` |
| `fact_` | Dữ liệu giao dịch: tồn theo ngày chốt, dự báo, PO còn mở, phiếu nhận, điều chuyển, lệnh khóa, kế hoạch giao, đề nghị mua, đề nghị điều chuyển | `fact_Inventory_SOH`, `fact_PO_Pending` |
| `cfg_` | Cấu hình: tham số chung (một dòng), ngưỡng riêng từng cặp, file chốt dự báo | `cfg_System` |
| `sys_` | Tài khoản, vai trò, quyền, lịch sử nạp, chất lượng dữ liệu, nhật ký thao tác, refresh token | `sys_User`, `sys_Audit_Log` |

## 2. Quy ước thiết kế

Theo đặc tả mục 8.1 và phần đầu `PremixTrack_V3_Schema.sql`:

- Khóa chính là số tự tăng (`INT` hoặc `BIGINT IDENTITY`); mã nghiệp vụ (mã nhà máy, mã nguyên liệu, số PO…) là `UNIQUE`; bảng khác tham chiếu bằng khóa số. Riêng `sys_Role` dùng `RoleCode` làm khóa (mã vai trò không đổi).
- Mọi lượng là **kilogram**, tên cột `*QtyKg`, kiểu `DECIMAL(18,0)` (số nguyên kg). Không có dữ liệu giá.
- **Không lưu giá trị tính được** (số ngày tồn kho, mức cảnh báo, thiếu hụt, dự phóng): công thức nằm một nơi ở `server/src/modules/*/domain/`, SQL chỉ trả dữ liệu thô (`BR-13`; chốt chặn G3 của dự án).
- Dữ liệu theo **ngày chốt** `SnapshotDate` = ngày làm việc của file ERP trừ 1 ngày (`BR-15e`); không dùng giờ hệ thống làm ngày nghiệp vụ, "hôm nay" do ứng dụng truyền vào qua tham số `@Today`.
- Thời điểm (`CreatedAt`, `UpdatedAt`, `ImportedAt`…) là `DATETIME2(0)` giờ UTC (`SYSUTCDATETIME()`); ngày chốt, ngày giao, tháng là `DATE`.
- Collation `Vietnamese_100_CI_AS_SC_UTF8` (không phân biệt hoa thường, nhận dấu tiếng Việt); `READ_COMMITTED_SNAPSHOT ON`; chỗ "đọc rồi ghi" khóa bằng `WITH (UPDLOCK, HOLDLOCK)` trong transaction.
- Mã nguyên liệu là **chuỗi** (giữ số 0 đầu).
- Đặt tên ràng buộc: `PK_<Bảng>`, `FK_<Nguồn>_<Đích>`, `UQ_<Bảng>_<Cột>`, `CK_<Bảng>_<Quy tắc>`, `DF_<Bảng>_<Cột>` (khung `.skill/skill.md`; một số ràng buộc kế thừa từ bản FE giữ tên rút gọn, ví dụ `FK_FacMat_Factory`).
- Sáu loại ràng buộc (NOT NULL, UNIQUE, PRIMARY KEY, FOREIGN KEY, CHECK, DEFAULT) đều được dùng; số CHECK, FK, UNIQUE được test `server/tests/unit/schemaBaseline.test.ts` so với `database/baseline.json` (chốt chặn G2), nên đổi schema phải sửa cả hai.
- Bảng chỉ thêm dòng, không sửa không xóa: `sys_Audit_Log`, `fact_Demand_Override`, `cfg_Forecast_Selection` (test `sqlGuards.test.ts` kiểm).
- Script `PremixTrack_V3_Schema.sql` không có lệnh `DROP`, chỉ chạy trên database mới (đã có bảng thì `THROW 50409`).

## 3. Sơ đồ quan hệ

Hình dưới chỉ gồm **quan hệ khóa ngoại** giữa các bảng (sinh từ schema). ERD có đủ cột, khóa chính, khóa duy nhất nằm ở [`database/schema/PremixTrack_V3_ERD.mermaid`](../database/schema/PremixTrack_V3_ERD.mermaid) (mở bằng trình xem Mermaid, ví dụ tiện ích Mermaid của VS Code hoặc <https://mermaid.live>).

<!-- BEGIN:erd -->
```mermaid
erDiagram
    dim_Factory ||--o{ cfg_Forecast_Selection : "FK_FcSel_Factory"
    dim_Factory ||--o{ cfg_Stock_Threshold : "FK_Threshold_Factory"
    dim_Factory ||--o{ dim_Factory_Material : "FK_FacMat_Factory"
    dim_Factory ||--o{ fact_Delivery_Plan : "FK_Plan_Factory"
    dim_Factory ||--o{ fact_Demand_Forecast : "FK_Forecast_Factory"
    dim_Factory ||--o{ fact_Internal_Transfer : "FK_TO_From"
    dim_Factory ||--o{ fact_Internal_Transfer : "FK_TO_To"
    dim_Factory ||--o{ fact_Inventory_Block : "FK_Block_Factory"
    dim_Factory ||--o{ fact_Inventory_Movement : "FK_Mov_Factory"
    dim_Factory ||--o{ fact_Inventory_SOH : "FK_SOH_Factory"
    dim_Factory ||--o{ fact_PO_Pending : "FK_POP_Factory"
    dim_Factory ||--o{ fact_PO_Receipt : "FK_POR_Factory"
    dim_Factory ||--o{ fact_Purchase_Request : "FK_Req_Factory"
    dim_Factory ||--o{ fact_Transfer_Request : "FK_TrReq_From"
    dim_Factory ||--o{ fact_Transfer_Request : "FK_TrReq_To"
    dim_Factory ||--o{ sys_Data_Quality_Issue : "FK_DQ_Factory"
    dim_Factory ||--o{ sys_User_Factory : "FK_UserFactory_Factory"
    dim_Factory_Material ||--o{ fact_Demand_Override : "FK_DemOv_Pair"
    dim_Factory_Material ||--o{ fact_Purchase_Need : "FK_Need_Pair"
    dim_Material ||--o{ cfg_Stock_Threshold : "FK_Threshold_Material"
    dim_Material ||--o{ dim_Factory_Material : "FK_FacMat_Material"
    dim_Material ||--o{ dim_Material_Substitution : "FK_Sub_Alt"
    dim_Material ||--o{ dim_Material_Substitution : "FK_Sub_Primary"
    dim_Material ||--o{ fact_Delivery_Plan : "FK_Plan_Material"
    dim_Material ||--o{ fact_Demand_Forecast : "FK_Forecast_Material"
    dim_Material ||--o{ fact_Internal_Transfer : "FK_TO_Material"
    dim_Material ||--o{ fact_Inventory_Block : "FK_Block_Material"
    dim_Material ||--o{ fact_Inventory_Movement : "FK_Mov_Material"
    dim_Material ||--o{ fact_Inventory_SOH : "FK_SOH_Material"
    dim_Material ||--o{ fact_PO_Pending : "FK_POP_Material"
    dim_Material ||--o{ fact_PO_Receipt : "FK_POR_Material"
    dim_Material ||--o{ fact_Purchase_Request : "FK_Req_Material"
    dim_Material ||--o{ fact_Transfer_Request : "FK_TrReq_Material"
    dim_Material ||--o{ sys_Data_Quality_Issue : "FK_DQ_Material"
    dim_Supplier ||--o{ fact_Delivery_Plan : "FK_Plan_Supplier"
    dim_Supplier ||--o{ fact_PO_Pending : "FK_POP_Supplier"
    dim_Supplier ||--o{ fact_PO_Receipt : "FK_POR_Supplier"
    dim_Supplier ||--o{ fact_Purchase_Request : "FK_Req_Supplier"
    sys_Import_Batch ||--o{ fact_Demand_Forecast : "FK_Forecast_Batch"
    sys_Import_Batch ||--o{ fact_Internal_Transfer : "FK_TO_Batch"
    sys_Import_Batch ||--o{ fact_Inventory_Movement : "FK_Mov_Batch"
    sys_Import_Batch ||--o{ fact_Inventory_SOH : "FK_SOH_Batch"
    sys_Import_Batch ||--o{ fact_PO_Pending : "FK_POP_Batch"
    sys_Import_Batch ||--o{ fact_PO_Receipt : "FK_POR_Batch"
    sys_Import_Batch ||--o{ sys_Data_Quality_Issue : "FK_DQ_Batch"
    sys_Role ||--o{ sys_Role_Permission : "FK_RolePerm_Role"
    sys_Role ||--o{ sys_User : "FK_sys_User_Role"
    sys_User ||--o{ cfg_Forecast_Selection : "FK_FcSel_User"
    sys_User ||--o{ cfg_Stock_Threshold : "FK_Threshold_User"
    sys_User ||--o{ cfg_System : "FK_cfg_System_User"
    sys_User ||--o{ fact_Delivery_Plan : "FK_Plan_User"
    sys_User ||--o{ fact_Demand_Override : "FK_DemOv_User"
    sys_User ||--o{ fact_Inventory_Block : "FK_Block_Released"
    sys_User ||--o{ fact_Inventory_Block : "FK_Block_User"
    sys_User ||--o{ fact_Purchase_Need : "FK_Need_User"
    sys_User ||--o{ fact_Purchase_Request : "FK_Req_User"
    sys_User ||--o{ fact_Transfer_Request : "FK_TrReq_User"
    sys_User ||--o{ sys_Audit_Log : "FK_Audit_User"
    sys_User ||--o{ sys_Import_Batch : "FK_Batch_User"
    sys_User ||--o{ sys_Refresh_Token : "FK_Refresh_User"
    sys_User ||--o{ sys_Role : "FK_sys_Role_User"
    sys_User ||--o{ sys_User_Factory : "FK_UserFactory_User"
```
<!-- END:erd -->

## 4. Từ điển dữ liệu

Mỗi bảng có: mô tả (khối chú thích ngay trước `CREATE TABLE`), bảng cột, rồi các ràng buộc CHECK, khóa gộp, khóa ngoại, chỉ mục. Cột "Ý nghĩa" lấy **nguyên văn chú thích cuối dòng trong SQL**; cột không có chú thích để trống (tên cột và mô tả bảng đã nêu ý nghĩa; chi tiết nghiệp vụ ở đặc tả mục 8.2 và `docs/domain/glossary.md`). Cột "Khóa" ghi PK, UQ (UNIQUE), FK; `IDENTITY` là số tự tăng.

<!-- BEGIN:dictionary -->
### Nhóm danh mục (`dim_*`): 5 bảng

#### `dim_Factory`

1.1 Nhà máy (sheet "Plants"). FactoryCode = "Mã nhà máy"; WarehouseCode = "Org codes". Một nhà máy một kho (Q-019); bộ nạp tra mã kho trong file ERP (Org code / Warehouse / WH) theo WarehouseCode để ra FactoryID (BR-02).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `FactoryID` | INT | không | IDENTITY; PK |  |  |
| `FactoryCode` | NVARCHAR(10) | không | UQ (UQ_dim_Factory_Code) |  | "Mã nhà máy" |
| `WarehouseCode` | NVARCHAR(10) | không | UQ (UQ_dim_Factory_WhCode) |  | "Org codes" |
| `FactoryName` | NVARCHAR(200) | có |  |  |  |
| `Region` | NVARCHAR(10) | không |  |  | SOUTH / NORTH / CENTRAL |
| `PlantType` | NVARCHAR(20) | có |  |  | "Type": Feed / Aqua (DM-06) |
| `IsActive` | BIT | không |  | `1` |  |

Ràng buộc CHECK:

- `CK_dim_Factory_Code`: `LEN(LTRIM(RTRIM(FactoryCode))) > 0`
- `CK_dim_Factory_WhCode`: `LEN(LTRIM(RTRIM(WarehouseCode))) > 0`
- `CK_dim_Factory_Region`: `Region IN (N'SOUTH', N'NORTH', N'CENTRAL')`

#### `dim_Material`

1.2 Nguyên liệu (sheet "Items"). MaterialCode là chuỗi (giữ số 0 đầu). Category và MaterialGroup ("Nhóm") đều dùng để lọc (BR-32, DM-07). BagKg = "Bao (kg)"; NULL = hàng xá. PIC, DisplayDecimals là thuộc tính riêng của web (BR-31).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `MaterialID` | INT | không | IDENTITY; PK |  |  |
| `MaterialCode` | NVARCHAR(20) | không | UQ (UQ_dim_Material_Code) |  | "Item code" |
| `MaterialName` | NVARCHAR(250) | không |  |  |  |
| `Category` | NVARCHAR(50) | không |  |  | Vitamin, Khoáng vi lượng, Enzyme... |
| `MaterialGroup` | NVARCHAR(20) | không |  |  | "Nhóm": Premix / Ngoài premix |
| `PackingSpec` | NVARCHAR(50) | có |  |  | "Quy cách": Bao 25kg, Xá (cân xe) |
| `BagKg` | DECIMAL(9,0) | có |  |  | kg mỗi bao; NULL = hàng xá |
| `ItemType` | NVARCHAR(10) | có |  |  | "Item type": RAW |
| `PIC` | NVARCHAR(100) | có |  |  | người phụ trách |
| `DisplayDecimals` | TINYINT | không |  | `0` | Q-023 |
| `IsActive` | BIT | không |  | `1` |  |

Ràng buộc CHECK:

- `CK_dim_Material_Code`: `LEN(LTRIM(RTRIM(MaterialCode))) > 0`
- `CK_dim_Material_Group`: `MaterialGroup IN (N'Premix', N'Ngoài premix')`
- `CK_dim_Material_Bag`: `BagKg IS NULL OR BagKg > 0`
- `CK_dim_Material_Dec`: `DisplayDecimals BETWEEN 0 AND 3`

#### `dim_Supplier`

1.3 Nhà cung cấp (sheet "Vendors"). SupplierType suy từ tiền tố VendorGroup: LOC_ -> LOCAL, FOR_ -> IMPORT (bộ nạp suy, DM-08). NCC mới trong file giao dịch được tự tạo (BR-21). LeadTimeDays là thuộc tính riêng của web, dùng cho "ngày muộn nhất phải đặt".

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `SupplierID` | INT | không | IDENTITY; PK |  |  |
| `SupplierCode` | NVARCHAR(20) | không | UQ (UQ_dim_Supplier_Code) |  | "Vendor account" |
| `SupplierName` | NVARCHAR(250) | không |  |  |  |
| `VendorGroup` | NVARCHAR(20) | có |  |  | "Group": LOC_RM, FOR_NRM... |
| `Country` | NVARCHAR(50) | có |  |  |  |
| `SupplierType` | NVARCHAR(10) | không |  | `N'LOCAL'` |  |
| `LeadTimeDays` | SMALLINT | có |  |  |  |
| `IsActive` | BIT | không |  | `1` |  |
| `ShortName` | NVARCHAR(30) | có | UQ lọc (UX_dim_Supplier_ShortName) |  | tên viết tắt hiển thị ở ô hẹp (Q-130); thuộc tính riêng của web, nạp Master không ghi đè |

Ràng buộc CHECK:

- `CK_dim_Supplier_Type`: `SupplierType IN (N'LOCAL', N'IMPORT')`
- `CK_dim_Supplier_Lead`: `LeadTimeDays IS NULL OR LeadTimeDays BETWEEN 0 AND 365`
- `CK_dim_Supplier_ShortName`: `ShortName IS NULL OR LEN(LTRIM(RTRIM(ShortName))) > 0`

Chỉ mục:

- `UX_dim_Supplier_ShortName` (UNIQUE): (ShortName) WHERE ShortName IS NOT NULL

#### `dim_Factory_Material`

1.4 Cặp nhà máy - nguyên liệu được theo dõi (sheet "Plant Items", DM-09). Cặp có ở đây mà không có dòng On Hand => SOH = 0 (BR-15c). IsTracked: web bật/tắt theo dõi (BR-31). IsActive (bản 3, Phụ lục A.12): cặp ngưng dùng theo Master (BR-31a), tách khỏi IsTracked do người dùng bật/tắt.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `FactoryID` | INT | không | PK; FK → dim_Factory.FactoryID |  |  |
| `MaterialID` | INT | không | PK; FK → dim_Material.MaterialID |  |  |
| `IsTracked` | BIT | không |  | `1` |  |
| `IsActive` | BIT | không |  | `1` |  |

Khóa gộp:

- `PK_dim_Factory_Material` (PRIMARY KEY): FactoryID, MaterialID

Khóa ngoại:

- `FK_FacMat_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_FacMat_Material`: (MaterialID) → `dim_Material`(MaterialID)

#### `dim_Material_Substitution`

1.5 Nguyên liệu thay thế [TÙY CHỌN - phục vụ thuật toán gợi ý sau này]

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `SubstitutionID` | INT | không | IDENTITY; PK |  |  |
| `PrimaryMaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_Sub_Pair) |  |  |
| `AltMaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_Sub_Pair) |  |  |
| `SubstitutionRatio` | DECIMAL(8,4) | không |  | `1` |  |
| `PriorityOrder` | TINYINT | không |  | `1` |  |
| `IsActive` | BIT | không |  | `1` |  |

Ràng buộc CHECK:

- `CK_Sub_Ratio`: `SubstitutionRatio > 0`
- `CK_Sub_NotSame`: `PrimaryMaterialID <> AltMaterialID`

Khóa gộp:

- `UQ_Sub_Pair` (UNIQUE): PrimaryMaterialID, AltMaterialID

Khóa ngoại:

- `FK_Sub_Primary`: (PrimaryMaterialID) → `dim_Material`(MaterialID)
- `FK_Sub_Alt`: (AltMaterialID) → `dim_Material`(MaterialID)

### Nhóm người dùng và hệ thống (`sys_*`): 8 bảng

#### `sys_Role`

2.0 Vai trò (DM-27, TASK-039): ADMIN tạo, sửa, xóa vai trò; mã là khóa, không đổi. FactoryScope: ALL = mọi nhà máy, ASSIGNED = chỉ nhà máy trong sys_User_Factory. ADMIN (IsSystem = 1) luôn đủ quyền trong code, không sửa, không xóa.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `RoleCode` | NVARCHAR(30) | không | PK |  |  |
| `RoleName` | NVARCHAR(100) | không | UQ (UQ_sys_Role_Name) |  |  |
| `Description` | NVARCHAR(250) | có |  |  |  |
| `FactoryScope` | NVARCHAR(10) | không |  | `N'ALL'` |  |
| `IsSystem` | BIT | không |  | `0` |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `UpdatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `UpdatedBy` | INT | có | FK → sys_User.UserID |  | khóa ngoại FK_sys_Role_User thêm sau sys_User |

Ràng buộc CHECK:

- `CK_sys_Role_Code`: `LEN(RoleCode) BETWEEN 2 AND 30 AND RoleCode COLLATE Latin1_General_BIN LIKE N'[A-Z]%' AND RoleCode COLLATE Latin1_General_BIN NOT LIKE N'%[^A-Z0-9_]%'` — Mã: chữ hoa không dấu, số, gạch dưới; bắt đầu bằng chữ; 2–30 ký tự (so nhị phân để không khớp chữ thường)
- `CK_sys_Role_Scope`: `FactoryScope IN (N'ALL', N'ASSIGNED')`

Khóa ngoại:

- `FK_sys_Role_User`: (UpdatedBy) → `sys_User`(UserID)

#### `sys_Role_Permission`

2.0a Quyền của vai trò. Danh mục mã quyền nằm ở code (server/src/modules/auth/domain/permissions.ts), không có bảng riêng.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `RoleCode` | NVARCHAR(30) | không | PK; FK → sys_Role.RoleCode |  |  |
| `PermissionCode` | NVARCHAR(50) | không | PK |  |  |

Khóa gộp:

- `PK_sys_Role_Permission` (PRIMARY KEY): RoleCode, PermissionCode

Khóa ngoại:

- `FK_RolePerm_Role`: (RoleCode) → `sys_Role`(RoleCode) ON DELETE CASCADE

#### `sys_User`

2.1 Người dùng. KHÔNG lưu mật khẩu dạng đọc được; chỉ lưu hash (bcrypt). Một người một vai trò (sys_Role).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `UserID` | INT | không | IDENTITY; PK |  |  |
| `Username` | NVARCHAR(50) | không | UQ (UQ_sys_User_Username) |  |  |
| `PasswordHash` | NVARCHAR(255) | không |  |  |  |
| `FullName` | NVARCHAR(150) | không |  |  |  |
| `Email` | NVARCHAR(200) | có |  |  |  |
| `RoleCode` | NVARCHAR(30) | không | FK → sys_Role.RoleCode | `N'VIEWER'` |  |
| `IsActive` | BIT | không |  | `1` |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `UpdatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Khóa ngoại:

- `FK_sys_User_Role`: (RoleCode) → `sys_Role`(RoleCode)

#### `sys_User_Factory`

2.2 Phạm vi nhà máy của người dùng

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `UserID` | INT | không | PK; FK → sys_User.UserID |  |  |
| `FactoryID` | INT | không | PK; FK → dim_Factory.FactoryID |  |  |

Khóa gộp:

- `PK_sys_User_Factory` (PRIMARY KEY): UserID, FactoryID

Khóa ngoại:

- `FK_UserFactory_User`: (UserID) → `sys_User`(UserID) ON DELETE CASCADE
- `FK_UserFactory_Factory`: (FactoryID) → `dim_Factory`(FactoryID)

#### `sys_Import_Batch`

2.3 Lịch sử mỗi lần nạp file: MỖI FILE MỘT LẦN NẠP (DM-14). BatchType: MASTER (Master Data), ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER, FORECAST. SnapshotDate = ngày chốt C (= D-1 với file "Cut off 06h D"; BR-15e). CutoffDate = ngày cut-off D ghi trên tên file; NULL nếu file không có (Master, POR, TO, Forecast). PeriodMonth = ngày đầu tháng; bắt buộc với FORECAST (tháng của nhu cầu, BR-15b). FileChecksum = SHA-256 (hex) của file gốc, để nhận ra file nạp lại.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `BatchID` | INT | không | IDENTITY; PK |  |  |
| `BatchType` | NVARCHAR(12) | không |  |  |  |
| `SnapshotDate` | DATE | không |  |  |  |
| `CutoffDate` | DATE | có |  |  |  |
| `PeriodMonth` | DATE | có |  |  |  |
| `FileName` | NVARCHAR(255) | không |  |  |  |
| `FileChecksum` | NVARCHAR(64) | có |  |  |  |
| `TotalRows` | INT | không |  | `0` |  |
| `ValidRows` | INT | không |  | `0` |  |
| `ErrorRows` | INT | không |  | `0` |  |
| `ImportedBy` | INT | không | FK → sys_User.UserID |  |  |
| `ImportedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `Notes` | NVARCHAR(500) | có |  |  |  |

Ràng buộc CHECK:

- `CK_Batch_Type`: `BatchType IN (N'MASTER', N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER', N'FORECAST', N'ERP_API')`
- `CK_Batch_Rows`: `ValidRows + ErrorRows <= TotalRows`
- `CK_Batch_Month`: `PeriodMonth IS NULL OR DAY(PeriodMonth) = 1`
- `CK_Batch_FcMonth`: `BatchType <> N'FORECAST' OR PeriodMonth IS NOT NULL`
- `CK_Batch_Cutoff`: `CutoffDate IS NULL OR CutoffDate = DATEADD(DAY, 1, SnapshotDate)`

Khóa ngoại:

- `FK_Batch_User`: (ImportedBy) → `sys_User`(UserID)

#### `sys_Data_Quality_Issue`

2.4 Kết quả kiểm tra chất lượng khi nạp (DM-15): kiểm chéo BR-15d, cặp thiếu trong Plant Items (BR-21a)... Ghi cảnh báo, không chặn nạp. FactoryID, MaterialID NULL khi vấn đề không thuộc một cặp.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `IssueID` | BIGINT | không | IDENTITY; PK |  |  |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |
| `RuleCode` | NVARCHAR(30) | không |  |  | ví dụ MOV_BALANCE, CLOSED_EQ_SOH, POR_EQ_RECEIVE |
| `Severity` | NVARCHAR(10) | không |  |  |  |
| `FactoryID` | INT | có | FK → dim_Factory.FactoryID |  |  |
| `MaterialID` | INT | có | FK → dim_Material.MaterialID |  |  |
| `Detail` | NVARCHAR(1000) | có |  |  |  |

Ràng buộc CHECK:

- `CK_DQ_Severity`: `Severity IN (N'INFO', N'WARNING', N'ERROR')`

Khóa ngoại:

- `FK_DQ_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)
- `FK_DQ_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_DQ_Material`: (MaterialID) → `dim_Material`(MaterialID)

Chỉ mục:

- `IX_DQ_Batch`: (BatchID, RuleCode)

#### `sys_Audit_Log`

2.5 Nhật ký thao tác (bản 3, Phụ lục A.4, GV-09, skill.md mục 5): ai, khi nào, hành động, đối tượng, kết quả. KHÔNG ghi mật khẩu, hash, token. Chỉ thêm dòng (ghi qua usp_Audit_Write trong cùng transaction với thao tác). UserID NULL khi đăng nhập sai bằng tên không tồn tại; Username giữ tên đã nhập để tra cứu. Có khóa ngoại tới sys_User: tài khoản đã có nhật ký tính là "có dữ liệu" khi xóa tài khoản (đặc tả 8.2, D3).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `AuditID` | BIGINT | không | IDENTITY; PK |  |  |
| `OccurredAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `UserID` | INT | có | FK → sys_User.UserID |  |  |
| `Username` | NVARCHAR(50) | có |  |  |  |
| `Action` | NVARCHAR(50) | không |  |  | ví dụ auth.login, user.create, block.release |
| `EntityType` | NVARCHAR(50) | có |  |  | ví dụ sys_User, fact_Inventory_Block |
| `EntityKey` | NVARCHAR(100) | có |  |  | khóa của đối tượng (ID, mã) |
| `Result` | NVARCHAR(10) | không |  |  | SUCCESS / FAILURE |
| `Detail` | NVARCHAR(1000) | có |  |  |  |
| `IpAddress` | NVARCHAR(45) | có |  |  | đủ cho IPv6 |

Ràng buộc CHECK:

- `CK_Audit_Action`: `LEN(LTRIM(RTRIM(Action))) > 0`
- `CK_Audit_Result`: `Result IN (N'SUCCESS', N'FAILURE')`

Khóa ngoại:

- `FK_Audit_User`: (UserID) → `sys_User`(UserID)

Chỉ mục:

- `IX_Audit_User`: (UserID, OccurredAt)

#### `sys_Refresh_Token`

2.6 Refresh token (bản 3, Q-012 Hybrid, US-ALL-03, migration 006). Chỉ lưu SHA-256 (hex 64 ký tự) của chuỗi ngẫu nhiên 32 byte, KHÔNG lưu token. Xoay vòng: mỗi lần refresh đánh dấu UsedAt của dòng cũ và thêm dòng mới; token đã dùng bị trình lại thì thu hồi mọi dòng của người dùng (RevokedAt). Mốc thời gian do app truyền vào (G9), SP không tự lấy giờ. Chưa có dọn dòng hết hạn (chưa có số đo).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `TokenID` | BIGINT | không | IDENTITY; PK |  |  |
| `UserID` | INT | không | FK → sys_User.UserID |  |  |
| `TokenHash` | CHAR(64) | không | UQ (UQ_Refresh_Hash) |  |  |
| `IssuedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `ExpiresAt` | DATETIME2(0) | không |  |  |  |
| `UsedAt` | DATETIME2(0) | có |  |  |  |
| `RevokedAt` | DATETIME2(0) | có |  |  |  |
| `IpAddress` | NVARCHAR(45) | có |  |  |  |

Ràng buộc CHECK:

- `CK_Refresh_Expiry`: `ExpiresAt > IssuedAt`

Khóa ngoại:

- `FK_Refresh_User`: (UserID) → `sys_User`(UserID)

Chỉ mục:

- `IX_Refresh_User`: (UserID)

### Nhóm cấu hình (`cfg_*`): 3 bảng

#### `cfg_System`

3.1 Tham số chung: MỘT dòng duy nhất, mỗi tham số một cột đúng kiểu (BR-12). Dạng một dòng cho phép ép ràng buộc giữa các cột (CRITICAL < WARNING < OVERSTOCK). MinActiveDays, ActualWindowDays: mặc định tạm (3 và 14), CHỜ NGƯỜI DÙNG XÁC NHẬN (Q-006). DM-25 (TASK-034): PoLateMonths, PoAgeReference = ngưỡng tuổi và mốc tính tuổi "PO trễ hạn nhận" (BR-19c, Q-047).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `ConfigID` | TINYINT | không | PK | `1` |  |
| `StandardMonthDays` | SMALLINT | không |  | `28` |  |
| `CriticalDays` | DECIMAL(6,1) | không |  | `7` |  |
| `WarningDays` | DECIMAL(6,1) | không |  | `15` |  |
| `OverstockDays` | DECIMAL(6,1) | không |  | `75` |  |
| `OverstockDaysLowUsage` | DECIMAL(6,1) | không |  | `90` |  |
| `LowUsageKgPerMonth` | DECIMAL(18,0) | không |  | `1000` |  |
| `MinActiveDays` | TINYINT | không |  | `3` |  |
| `ActualWindowDays` | TINYINT | không |  | `14` |  |
| `PoLateMonths` | TINYINT | không |  | `3` | tháng dương lịch |
| `PoAgeReference` | NVARCHAR(10) | không |  | `N'SNAPSHOT'` | SNAPSHOT (ngày chốt C) / TODAY |
| `DeliveryDays` | DECIMAL(6,1) | không |  | `7` | N chung: ngày tiêu hao mỗi lần giao (BR-36a, DM-26) |
| `BulkDeliveryKg` | DECIMAL(18,0) | không |  | `30000` | lượng mặc định một lần giao hàng xá (BR-36a) |
| `UnusedStockDays` | SMALLINT | không |  | `60` | Bản 3, Phụ lục A.11 (đặc tả 7.2b, 8.5): cờ bổ sung BR-49 → BR-51, BR-48; giá trị mặc định PROPOSED. BR-49 |
| `ReorderCoverDays` | DECIMAL(6,1) | không |  | `20` | BR-50 |
| `UsageDeviationPct` | DECIMAL(5,1) | không |  | `30` | BR-51 (%) |
| `StaleDataDays` | SMALLINT | không |  | `2` | BR-48 |
| `TransitAlertDays` | SMALLINT | không |  | `7` | BR-44 (plan TASK-TO T3): TO đi đường từ N ngày thì gắn cờ |
| `UpdatedBy` | INT | có | FK → sys_User.UserID |  |  |
| `UpdatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `TransferLeadDays` | TINYINT | không |  | `2` | BR-64 (TASK-TR, migration 009): ngày vận chuyển điều chuyển; ngày cần mặc định = hôm nay + số này |

Ràng buộc CHECK:

- `CK_cfg_OneRow`: `ConfigID = 1`
- `CK_cfg_StdDays`: `StandardMonthDays BETWEEN 20 AND 31`
- `CK_cfg_Order`: `CriticalDays > 0 AND CriticalDays < WarningDays AND WarningDays < OverstockDays AND OverstockDays <= OverstockDaysLowUsage`
- `CK_cfg_LowUsage`: `LowUsageKgPerMonth >= 0`
- `CK_cfg_Window`: `MinActiveDays >= 1 AND ActualWindowDays >= MinActiveDays`
- `CK_cfg_PoLate`: `PoLateMonths BETWEEN 1 AND 24`
- `CK_cfg_PoAgeRef`: `PoAgeReference IN (N'SNAPSHOT', N'TODAY')`
- `CK_cfg_DeliveryDays`: `DeliveryDays BETWEEN 1 AND 365`
- `CK_cfg_BulkDelivery`: `BulkDeliveryKg > 0`
- `CK_cfg_UnusedStock`: `UnusedStockDays >= 1`
- `CK_cfg_ReorderCover`: `ReorderCoverDays > 0`
- `CK_cfg_UsageDev`: `UsageDeviationPct > 0`
- `CK_cfg_StaleData`: `StaleDataDays >= 1`
- `CK_cfg_TransitAlert`: `TransitAlertDays BETWEEN 1 AND 365`
- `CK_cfg_TransferLead`: `TransferLeadDays BETWEEN 0 AND 30`

Khóa ngoại:

- `FK_cfg_System_User`: (UpdatedBy) → `sys_User`(UserID)

#### `cfg_Stock_Threshold`

3.2 Ngưỡng riêng cho từng cặp (nhà máy, nguyên liệu). CHỈ lưu phần người dùng ghi đè; không có dòng nghĩa là dùng mặc định trong cfg_System. DM-23 (TASK-031): SafetyDays = số ngày an toàn của cặp cho dự phóng tồn (BR-35); không thuộc thứ tự ngưỡng BR-12a. DM-26 (TASK-035): DeliveryDays, DeliveryQtyKg = N riêng và định mức một chuyến của cặp (BR-36a); không thuộc thứ tự ngưỡng.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `ThresholdID` | INT | không | IDENTITY; PK |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID; UQ (UQ_Threshold_Pair) |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_Threshold_Pair) |  |  |
| `WarningDays` | DECIMAL(6,1) | có |  |  | DOI dưới mức này => WARNING |
| `OverstockDays` | DECIMAL(6,1) | có |  |  | DOI trên mức này => OVERSTOCK |
| `SafetyDays` | DECIMAL(6,1) | có |  |  | số ngày an toàn (BR-35); NULL => CriticalDays của cfg_System |
| `DeliveryDays` | DECIMAL(6,1) | có |  |  | N riêng của cặp (BR-36a); NULL => nguồn U kế tiếp |
| `DeliveryQtyKg` | DECIMAL(18,0) | có |  |  | định mức một chuyến của cặp (BR-36a); NULL => nguồn U kế tiếp |
| `Note` | NVARCHAR(250) | có |  |  |  |
| `UpdatedBy` | INT | có | FK → sys_User.UserID |  |  |
| `UpdatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Ràng buộc CHECK:

- `CK_Threshold_Any`: `WarningDays IS NOT NULL OR OverstockDays IS NOT NULL OR SafetyDays IS NOT NULL OR DeliveryDays IS NOT NULL OR DeliveryQtyKg IS NOT NULL`
- `CK_Threshold_Pos`: `(WarningDays IS NULL OR WarningDays > 0) AND (OverstockDays IS NULL OR OverstockDays > 0)`
- `CK_Threshold_Order`: `WarningDays IS NULL OR OverstockDays IS NULL OR WarningDays < OverstockDays`
- `CK_Threshold_Safety`: `SafetyDays IS NULL OR SafetyDays BETWEEN 0 AND 365`
- `CK_Threshold_Delivery`: `(DeliveryDays IS NULL OR DeliveryDays BETWEEN 1 AND 365) AND (DeliveryQtyKg IS NULL OR DeliveryQtyKg > 0)`

Khóa gộp:

- `UQ_Threshold_Pair` (UNIQUE): FactoryID, MaterialID

Khóa ngoại:

- `FK_Threshold_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_Threshold_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_Threshold_User`: (UpdatedBy) → `sys_User`(UserID)

#### `cfg_Forecast_Selection`

6.6 File chốt dự báo theo (tháng, nhà máy) (F03b, BR-55, BR-57, US-SUP-11; thêm ở bản 3, migration 007). CHỈ THÊM DÒNG: mỗi lần chọn hoặc "về mặc định" (VersionDate NULL) là một dòng mới, không sửa, không xóa. Số dự báo áp dụng tại C chọn ở Domain (position/domain/forecastSelection.ts): dòng có EffectiveDate <= C lớn nhất (bằng nhau: SelectionID lớn nhất). Không có UNIQUE: cho phép nhiều dòng cùng (tháng, nhà máy, ngày hiệu lực), dòng sau thắng (cùng kiểu BR-05b). Không FK tới fact_Demand_Forecast (không có khóa duy nhất theo (tháng, version)); usp_Forecast_SelectFinal kiểm version có dòng.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `SelectionID` | INT | không | IDENTITY; PK |  |  |
| `PeriodMonth` | DATE | không |  |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `VersionDate` | DATE | có |  |  |  |
| `EffectiveDate` | DATE | không |  |  |  |
| `Reason` | NVARCHAR(200) | có |  |  |  |
| `SelectedBy` | INT | không | FK → sys_User.UserID |  |  |
| `SelectedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Ràng buộc CHECK:

- `CK_FcSel_Month`: `DAY(PeriodMonth) = 1`
- `CK_FcSel_Effective`: `EffectiveDate >= PeriodMonth AND EffectiveDate < DATEADD(MONTH, 1, PeriodMonth)`

Khóa ngoại:

- `FK_FcSel_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_FcSel_User`: (SelectedBy) → `sys_User`(UserID)

### Nhóm dữ liệu giao dịch (`fact_*`): 12 bảng

#### `fact_Inventory_SOH`

4.1 Tồn kho theo ngày chốt (file On Hand, sheet "SOH"). CHỈ lưu dòng SUB INV = RAW (DM-11); dòng TRANSIT chỉ dùng kiểm chéo, không lưu (hàng đi đường lấy từ TO, BR-20). File bỏ mã tồn 0 => cặp có trong dim_Factory_Material mà không có dòng thì SOH = 0 (BR-15c). SOH âm: bộ nạp báo lỗi dòng (Q-005).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `SohID` | BIGINT | không | IDENTITY; PK |  |  |
| `SnapshotDate` | DATE | không | UQ (UQ_SOH_Key) |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID; UQ (UQ_SOH_Key) |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_SOH_Key) |  |  |
| `SohQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |

Ràng buộc CHECK:

- `CK_SOH_Qty`: `SohQtyKg >= 0`

Khóa gộp:

- `UQ_SOH_Key` (UNIQUE): SnapshotDate, FactoryID, MaterialID

Khóa ngoại:

- `FK_SOH_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_SOH_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_SOH_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)

Chỉ mục:

- `IX_SOH_FacMat`: (FactoryID, MaterialID, SnapshotDate) INCLUDE (SohQtyKg)

#### `fact_Demand_Forecast`

4.2 Dự báo nhu cầu một tháng (file Forecast "RM Usage", BR-15b, DM-16). Mỗi file = một version; VersionDate = ngày lập; ForecastWeek = số tuần trong tên file (chỉ để hiển thị). Tính toán dùng version mới nhất của tháng có VersionDate <= ngày chốt (BR-14).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `ForecastID` | BIGINT | không | IDENTITY; PK |  |  |
| `PeriodMonth` | DATE | không | UQ (UQ_Forecast_Key) |  |  |
| `VersionDate` | DATE | không | UQ (UQ_Forecast_Key) |  |  |
| `ForecastWeek` | TINYINT | có |  |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID; UQ (UQ_Forecast_Key) |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_Forecast_Key) |  |  |
| `ForecastQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |

Ràng buộc CHECK:

- `CK_Forecast_Qty`: `ForecastQtyKg >= 0`
- `CK_Forecast_Month`: `DAY(PeriodMonth) = 1`
- `CK_Forecast_Week`: `ForecastWeek IS NULL OR ForecastWeek BETWEEN 1 AND 53`

Khóa gộp:

- `UQ_Forecast_Key` (UNIQUE): PeriodMonth, VersionDate, FactoryID, MaterialID

Khóa ngoại:

- `FK_Forecast_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_Forecast_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_Forecast_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)

Chỉ mục:

- `IX_Forecast_FacMat`: (FactoryID, MaterialID, PeriodMonth, VersionDate) INCLUDE (ForecastQtyKg)

#### `fact_Inventory_Movement`

4.3 Nhập - xuất - tồn lũy kế từ ngày 1 của tháng (file Inventory Movement Report, sheet "INV46", DM-10). Lưu NGUYÊN số MTD của file. Số phát sinh từng ngày = MTD tại C - MTD tại ngày chốt liền trước cùng tháng, tính ở Domain (BR-15a), không lưu (BR-13). Tiêu hao thực tế lấy từ WipIssueQtyKg (BR-06). AdjustQtyKg có thể âm.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `MovementID` | BIGINT | không | IDENTITY; PK |  |  |
| `SnapshotDate` | DATE | không | UQ (UQ_Mov_Key) |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID; UQ (UQ_Mov_Key) |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_Mov_Key) |  |  |
| `BeginQtyKg` | DECIMAL(18,0) | không |  |  | "Begin Onhand Qty" |
| `ReceiveQtyKg` | DECIMAL(18,0) | không |  |  | "Qty Receive" |
| `WipIssueQtyKg` | DECIMAL(18,0) | không |  |  | "Wip Issue Qty" |
| `TransferInQtyKg` | DECIMAL(18,0) | không |  |  | "Transfer In Qty" |
| `TransferOutQtyKg` | DECIMAL(18,0) | không |  |  | "Transfer Out Qty" |
| `AdjustQtyKg` | DECIMAL(18,0) | không |  |  | "Adjust Qty" |
| `ClosedQtyKg` | DECIMAL(18,0) | không |  |  | "Closed Onhand Qty" |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |

Ràng buộc CHECK:

- `CK_Mov_Qty`: `BeginQtyKg >= 0 AND ReceiveQtyKg >= 0 AND WipIssueQtyKg >= 0 AND TransferInQtyKg >= 0 AND TransferOutQtyKg >= 0 AND ClosedQtyKg >= 0`

Khóa gộp:

- `UQ_Mov_Key` (UNIQUE): SnapshotDate, FactoryID, MaterialID

Khóa ngoại:

- `FK_Mov_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_Mov_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_Mov_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)

Chỉ mục:

- `IX_Mov_FacMat`: (FactoryID, MaterialID, SnapshotDate) INCLUDE (WipIssueQtyKg, ReceiveQtyKg)

#### `fact_PO_Pending`

4.4 PO và PAG còn mở theo ngày chốt (file PO Pending, sheet "FINISH PENDING", DM-12). DocType: PO hoặc PAG (hợp đồng khung, Line status Effective) - PAG tính vào hàng đang về như PO nhưng hiển thị tách riêng (BR-19b). RemainingQtyKg lấy NGUYÊN cột "Deliver remainder" (BR-19). Khóa có DeliveryDate: một (PO, NL) có thể có nhiều ngày giao (Q-013). DeliveryDate thực chất là NGÀY TẠO PO (ERP để mặc định ngày giao = ngày tạo; chủ dự án chốt 12/10/2026, PLAN-003 D8): chỉ dùng cho "PO trễ hạn nhận" (BR-19c) và thứ tự FIFO, không dùng để đoán ngày hàng về. Tên cột giữ nguyên. PONote = ghép "Note(PO-HD)" và "PO Notes"; dùng để khớp mã đề nghị mua (BR-27). POR và PO Pending phải nạp cùng ngày chốt (BR-17).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `PoPendingID` | BIGINT | không | IDENTITY; PK |  |  |
| `SnapshotDate` | DATE | không | UQ (UQ_POP_Key) |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `SupplierID` | INT | không | FK → dim_Supplier.SupplierID |  |  |
| `DocType` | NVARCHAR(3) | không |  |  | PO / PAG |
| `PONumber` | NVARCHAR(30) | không | UQ (UQ_POP_Key) |  | "Purchase order/PAG" |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_POP_Key) |  |  |
| `OrderedQtyKg` | DECIMAL(18,0) | không |  |  | "Quantity" |
| `ReceivedQtyKg` | DECIMAL(18,0) | không |  |  | "Received/Release" |
| `RemainingQtyKg` | DECIMAL(18,0) | không |  |  | "Deliver remainder" |
| `DeliveryDate` | DATE | có | UQ (UQ_POP_Key) |  | "Delivery date" của file = ngày tạo PO |
| `LineStatus` | NVARCHAR(20) | có |  |  | "Line status": Open Order / Effective |
| `PONote` | NVARCHAR(1000) | có |  |  |  |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |

Ràng buộc CHECK:

- `CK_POP_DocType`: `DocType IN (N'PO', N'PAG')`
- `CK_POP_Qty`: `OrderedQtyKg >= 0 AND ReceivedQtyKg >= 0 AND RemainingQtyKg >= 0`

Khóa gộp:

- `UQ_POP_Key` (UNIQUE): SnapshotDate, PONumber, MaterialID, DeliveryDate

Khóa ngoại:

- `FK_POP_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_POP_Supplier`: (SupplierID) → `dim_Supplier`(SupplierID)
- `FK_POP_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_POP_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)

Chỉ mục:

- `IX_POP_FacMat`: (FactoryID, MaterialID, SnapshotDate) INCLUDE (RemainingQtyKg, DeliveryDate, DocType)

#### `fact_PO_Receipt`

5.1 Phiếu nhận hàng từ nhà cung cấp (file "PO receipt DDMMYY-DDMMYY", sheet "POR", DM-13). File không có số dòng PO => khóa (ReceiptNumber, MaterialID). ReceivedQtyKg = cột "Quantity"; bộ nạp kiểm cột "Unit" = Kg (BR-18a). InventoryDate = "Date Delivery": ngày tồn kho tăng, dùng để so với ngày chốt. PAGNumber = cột "PAG" (0 hoặc rỗng => NULL). Không có FK tới PO: PO hoàn tất sẽ không còn trong fact_PO_Pending. Nạp thay các dòng có InventoryDate trong khoảng ngày của tên file (BR-18).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `ReceiptID` | BIGINT | không | IDENTITY; PK |  |  |
| `ReceiptNumber` | NVARCHAR(30) | không | UQ (UQ_POR_Key) |  | "POR" |
| `PONumber` | NVARCHAR(30) | không |  |  | "PO Number" |
| `PAGNumber` | NVARCHAR(30) | có |  |  | "PAG" |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `SupplierID` | INT | không | FK → dim_Supplier.SupplierID |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_POR_Key) |  |  |
| `InventoryDate` | DATE | không |  |  |  |
| `ReceivedQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |

Ràng buộc CHECK:

- `CK_POR_Qty`: `ReceivedQtyKg >= 0`

Khóa gộp:

- `UQ_POR_Key` (UNIQUE): ReceiptNumber, MaterialID

Khóa ngoại:

- `FK_POR_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_POR_Supplier`: (SupplierID) → `dim_Supplier`(SupplierID)
- `FK_POR_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_POR_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)

Chỉ mục:

- `IX_POR_FacMat`: (FactoryID, MaterialID, InventoryDate) INCLUDE (ReceivedQtyKg)

#### `fact_Internal_Transfer`

5.2 Điều chuyển nội bộ giữa các nhà máy (TransferOrderInquiryTmp_*.xlsx). Nạp theo kiểu CẬP NHẬT theo khóa (TransferNumber, MaterialID) (BR-19a). Tồn kho nhà máy nhận tăng theo ReceivedQtyKg (BR-20a, BR-47); PostedQtyKg của kế toán, không dùng. Đang đi đường tại C: BR-20. TO có một đầu ngoài các nhà máy của Master: bộ nạp từ chối dòng, báo lỗi (Q-003). File không có số dòng -> giả định mỗi nguyên liệu xuất hiện một lần trong một TO.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `TransferID` | BIGINT | không | IDENTITY; PK |  |  |
| `TransferNumber` | NVARCHAR(30) | không | UQ (UQ_TO_Key) |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ (UQ_TO_Key) |  |  |
| `FromFactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `ToFactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `TransferStatus` | NVARCHAR(10) | không |  |  |  |
| `ShippedDate` | DATE | có |  |  |  |
| `ReceivedDate` | DATE | có |  |  |  |
| `TransferQtyKg` | DECIMAL(18,0) | không |  | `0` |  |
| `ShippedQtyKg` | DECIMAL(18,0) | không |  | `0` |  |
| `ReceivedQtyKg` | DECIMAL(18,0) | không |  | `0` |  |
| `PostedQtyKg` | DECIMAL(18,0) | không |  | `0` |  |
| `ScrappedQtyKg` | DECIMAL(18,0) | không |  | `0` |  |
| `BatchID` | INT | không | FK → sys_Import_Batch.BatchID |  |  |

Ràng buộc CHECK:

- `CK_TO_Status`: `TransferStatus IN (N'Created', N'Shipped', N'Received')`
- `CK_TO_Factories`: `FromFactoryID <> ToFactoryID`
- `CK_TO_Qty`: `TransferQtyKg >= 0 AND ShippedQtyKg >= 0 AND ReceivedQtyKg >= 0 AND PostedQtyKg >= 0 AND ScrappedQtyKg >= 0`
- `CK_TO_RecvDate`: `TransferStatus <> N'Received' OR ReceivedDate IS NOT NULL`
- `CK_TO_DateOrder`: `ShippedDate IS NULL OR ReceivedDate IS NULL OR ReceivedDate >= ShippedDate`

Khóa gộp:

- `UQ_TO_Key` (UNIQUE): TransferNumber, MaterialID

Khóa ngoại:

- `FK_TO_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_TO_From`: (FromFactoryID) → `dim_Factory`(FactoryID)
- `FK_TO_To`: (ToFactoryID) → `dim_Factory`(FactoryID)
- `FK_TO_Batch`: (BatchID) → `sys_Import_Batch`(BatchID)

Chỉ mục:

- `IX_TO_From`: (FromFactoryID, MaterialID)

#### `fact_Inventory_Block`

6.1 Chặn tồn thủ công (hàng block / chờ kết quả kiểm nghiệm). Tách riêng khỏi snapshot SOH để không mất khi nạp snapshot mới. Hiệu lực tại C: BR-04.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `BlockID` | INT | không | IDENTITY; PK |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID |  |  |
| `BlockedQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `Reason` | NVARCHAR(250) | có |  |  |  |
| `StartDate` | DATE | không |  |  |  |
| `EndDate` | DATE | có |  |  |  |
| `CreatedBy` | INT | không | FK → sys_User.UserID |  |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `ReleasedBy` | INT | có | FK → sys_User.UserID |  | ai bỏ chặn |
| `ReleasedAt` | DATETIME2(0) | có |  |  | thời điểm bỏ chặn |

Ràng buộc CHECK:

- `CK_Block_Qty`: `BlockedQtyKg > 0`
- `CK_Block_Dates`: `EndDate IS NULL OR EndDate >= StartDate`
- `CK_Block_Release`: `(ReleasedBy IS NULL AND ReleasedAt IS NULL) OR (ReleasedBy IS NOT NULL AND ReleasedAt IS NOT NULL AND EndDate IS NOT NULL)` — Bỏ chặn: ghi đủ cả người và thời điểm, và phải có EndDate (BR-28). Không có cột Status riêng (trạng thái suy ra từ EndDate).

Khóa ngoại:

- `FK_Block_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_Block_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_Block_User`: (CreatedBy) → `sys_User`(UserID)
- `FK_Block_Released`: (ReleasedBy) → `sys_User`(UserID)

Chỉ mục:

- `IX_Block_FacMat`: (FactoryID, MaterialID) INCLUDE (StartDate, EndDate, BlockedQtyKg)

#### `fact_Delivery_Plan`

6.2 Kế hoạch giao hàng theo ngày (BR-26). Lưới tuần nhập tấn, lưu kg (BR-33). Dòng chưa có PO (PONumber NULL): cho nhiều dòng cùng ngày (Q-004) => khóa duy nhất chỉ áp cho dòng có PONumber, bằng chỉ mục có điều kiện UX_Plan_Key (DM-02).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `PlanID` | BIGINT | không | IDENTITY; PK |  |  |
| `PlanDate` | DATE | không | UQ lọc (UX_Plan_Key) |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID; UQ lọc (UX_Plan_Key) |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID; UQ lọc (UX_Plan_Key) |  |  |
| `SupplierID` | INT | không | FK → dim_Supplier.SupplierID; UQ lọc (UX_Plan_Key) |  |  |
| `PONumber` | NVARCHAR(30) | có | UQ lọc (UX_Plan_Key) |  |  |
| `PlannedQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `Note` | NVARCHAR(250) | có |  |  |  |
| `CreatedBy` | INT | không | FK → sys_User.UserID |  |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `UpdatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Ràng buộc CHECK:

- `CK_Plan_Qty`: `PlannedQtyKg > 0`

Khóa ngoại:

- `FK_Plan_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_Plan_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_Plan_Supplier`: (SupplierID) → `dim_Supplier`(SupplierID)
- `FK_Plan_User`: (CreatedBy) → `sys_User`(UserID)

Chỉ mục:

- `UX_Plan_Key` (UNIQUE): (PlanDate, FactoryID, MaterialID, SupplierID, PONumber)
- `IX_Plan_FacMat`: (FactoryID, MaterialID, PlanDate) INCLUDE (PlannedQtyKg)

#### `fact_Purchase_Request`

6.3 Đề nghị mua gửi Purchaser (file nháp xuất ra Excel) [CÓ THỂ TẠO SAU] RequestCode ghi vào ô ghi chú của dòng PO trên ERP để khớp lại khi nạp PO pending (tìm trong fact_PO_Pending.PONote). Trạng thái MATCHED cần có số PO khớp (BR-27).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `RequestID` | INT | không | IDENTITY; PK |  |  |
| `RequestCode` | NVARCHAR(30) | không | UQ (UQ_Req_Code) |  |  |
| `RequestDate` | DATE | không |  |  |  |
| `FactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID |  |  |
| `SupplierID` | INT | có | FK → dim_Supplier.SupplierID |  |  |
| `RequestedQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `NeedByDate` | DATE | có |  |  |  |
| `RequestStatus` | NVARCHAR(10) | không |  | `N'SENT'` |  |
| `MatchedPONumber` | NVARCHAR(30) | có |  |  |  |
| `CreatedBy` | INT | không | FK → sys_User.UserID |  |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Ràng buộc CHECK:

- `CK_Req_Qty`: `RequestedQtyKg > 0`
- `CK_Req_Status`: `RequestStatus IN (N'SENT', N'MATCHED', N'EXPIRED', N'CANCELLED')`
- `CK_Req_Matched`: `RequestStatus <> N'MATCHED' OR MatchedPONumber IS NOT NULL`
- `CK_Req_NeedBy`: `NeedByDate IS NULL OR NeedByDate >= RequestDate`

Khóa ngoại:

- `FK_Req_Factory`: (FactoryID) → `dim_Factory`(FactoryID)
- `FK_Req_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_Req_Supplier`: (SupplierID) → `dim_Supplier`(SupplierID)
- `FK_Req_User`: (CreatedBy) → `sys_User`(UserID)

Chỉ mục:

- `IX_Req_FacMat`: (FactoryID, MaterialID, RequestStatus) INCLUDE (RequestedQtyKg, NeedByDate)

#### `fact_Demand_Override`

6.4 Nhu cầu tháng sửa tay theo cặp (BR-05a, BR-05b, DM-24). CHỈ THÊM DÒNG: mỗi lần sửa hoặc bỏ là một dòng mới, không sửa, không xóa. DemandQtyKg NULL = bỏ sửa tay từ EffectiveDate. Số áp dụng tại C chọn ở Domain (BR-05b).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `OverrideID` | BIGINT | không | IDENTITY; PK |  |  |
| `FactoryID` | INT | không | FK → dim_Factory_Material.FactoryID, MaterialID |  |  |
| `MaterialID` | INT | không | FK → dim_Factory_Material.FactoryID, MaterialID |  |  |
| `PeriodMonth` | DATE | không |  |  |  |
| `EffectiveDate` | DATE | không |  |  |  |
| `DemandQtyKg` | DECIMAL(18,0) | có |  |  |  |
| `Reason` | NVARCHAR(250) | không |  |  |  |
| `CreatedBy` | INT | không | FK → sys_User.UserID |  |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Ràng buộc CHECK:

- `CK_DemOv_Month`: `DAY(PeriodMonth) = 1`
- `CK_DemOv_Effective`: `EffectiveDate >= PeriodMonth AND EffectiveDate < DATEADD(MONTH, 1, PeriodMonth)`
- `CK_DemOv_Qty`: `DemandQtyKg IS NULL OR DemandQtyKg >= 0`
- `CK_DemOv_Reason`: `LEN(LTRIM(RTRIM(Reason))) > 0`

Khóa ngoại:

- `FK_DemOv_Pair`: (FactoryID, MaterialID) → `dim_Factory_Material`(FactoryID, MaterialID)
- `FK_DemOv_User`: (CreatedBy) → `sys_User`(UserID)

Chỉ mục:

- `IX_DemOv_Key`: (FactoryID, MaterialID, PeriodMonth, EffectiveDate, OverrideID) INCLUDE (DemandQtyKg)

#### `fact_Purchase_Need`

6.5 Danh sách cần mua (F08b, đặc tả 5.9, Q-027, Q-028; thêm ở bản 3, migration 004). Cặp (NM, NL) thiếu nguồn do người lập kế hoạch ghi lại để xem lại. Lượng thiếu tới hết C+28 + mức an toàn do server tính (domain), SP không tính (G3). Mỗi cặp một dòng WAITING; WAITING → CONVERTED hoặc DROPPED là trạng thái cuối (dòng mới cho cặp ấy được phép sau đó). Người sửa cuối ghi ở sys_Audit_Log, không thêm cột.

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `NeedID` | INT | không | IDENTITY; PK |  |  |
| `FactoryID` | INT | không | FK → dim_Factory_Material.FactoryID, MaterialID; UQ lọc (UX_Need_Waiting) |  |  |
| `MaterialID` | INT | không | FK → dim_Factory_Material.FactoryID, MaterialID; UQ lọc (UX_Need_Waiting) |  |  |
| `SnapshotDate` | DATE | không |  |  |  |
| `ShortageKg` | DECIMAL(18,0) | không |  |  |  |
| `NeedStatus` | NVARCHAR(10) | không |  | `N'WAITING'` |  |
| `CreatedBy` | INT | không | FK → sys_User.UserID |  |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |

Ràng buộc CHECK:

- `CK_Need_Qty`: `ShortageKg > 0`
- `CK_Need_Status`: `NeedStatus IN (N'WAITING', N'CONVERTED', N'DROPPED')`

Khóa ngoại:

- `FK_Need_Pair`: (FactoryID, MaterialID) → `dim_Factory_Material`(FactoryID, MaterialID)
- `FK_Need_User`: (CreatedBy) → `sys_User`(UserID)

Chỉ mục:

- `UX_Need_Waiting` (UNIQUE): (FactoryID, MaterialID)

#### `fact_Transfer_Request`

6.7 Đề nghị điều chuyển nguyên liệu giữa các nhà máy (F09, BR-60 → BR-66, US-SUP-13; thêm ở bản 3, migration 009). Khung soi: fact_Purchase_Request. Chỉ là đề nghị của hệ thống, KHÔNG làm đổi tồn, vị thế hay dự phóng (chỉ TO thật ở fact_Internal_Transfer mới tính, BR-20, BR-66). RequestCode = 'TR' + yyMMdd + '-' + số thứ tự trong ngày (BR-63). MATCHED phải có số TO (MatchedTransferNumber); một số TO chỉ gắn một đề nghị MATCHED (UX_TrReq_MatchedTO, BR-65). Không FK tới fact_Internal_Transfer: khóa TO là (TransferNumber, MaterialID) và số TO có thể chưa được nạp lúc xác nhận. SENT không tự hết hạn (BR-63). Lượng dư, lượng thiếu, đề xuất do domain tính, SP không tính (G3).

| Cột | Kiểu | NULL | Khóa | Mặc định | Ý nghĩa (chú thích trong SQL) |
|---|---|---|---|---|---|
| `TransferRequestID` | INT | không | IDENTITY; PK |  |  |
| `RequestCode` | NVARCHAR(30) | không | UQ (UQ_TrReq_Code) |  |  |
| `RequestDate` | DATE | không |  |  |  |
| `FromFactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `ToFactoryID` | INT | không | FK → dim_Factory.FactoryID |  |  |
| `MaterialID` | INT | không | FK → dim_Material.MaterialID |  |  |
| `RequestedQtyKg` | DECIMAL(18,0) | không |  |  |  |
| `NeedByDate` | DATE | không |  |  |  |
| `RequestStatus` | NVARCHAR(10) | không |  | `N'SENT'` |  |
| `MatchedTransferNumber` | NVARCHAR(30) | có | UQ lọc (UX_TrReq_MatchedTO) |  |  |
| `CreatedBy` | INT | không | FK → sys_User.UserID |  |  |
| `CreatedAt` | DATETIME2(0) | không |  | `SYSUTCDATETIME()` |  |
| `PlannedShipDate` | DATE | có |  |  | ngày xuất dự kiến khi Đồng ý (BR-67, BR-69; migration 010) |

Ràng buộc CHECK:

- `CK_TrReq_Qty`: `RequestedQtyKg > 0`
- `CK_TrReq_Status`: `RequestStatus IN (N'SENT', N'MATCHED', N'EXPIRED', N'CANCELLED')`
- `CK_TrReq_Factories`: `FromFactoryID <> ToFactoryID`
- `CK_TrReq_Matched`: `RequestStatus <> N'MATCHED' OR MatchedTransferNumber IS NOT NULL`
- `CK_TrReq_NeedBy`: `NeedByDate >= RequestDate`

Khóa ngoại:

- `FK_TrReq_From`: (FromFactoryID) → `dim_Factory`(FactoryID)
- `FK_TrReq_To`: (ToFactoryID) → `dim_Factory`(FactoryID)
- `FK_TrReq_Material`: (MaterialID) → `dim_Material`(MaterialID)
- `FK_TrReq_User`: (CreatedBy) → `sys_User`(UserID)

Chỉ mục:

- `IX_TrReq_From`: (FromFactoryID, MaterialID, RequestStatus) INCLUDE (RequestedQtyKg)
- `UX_TrReq_MatchedTO` (UNIQUE): (MatchedTransferNumber)
<!-- END:dictionary -->

## 5. Stored procedure

Mọi thao tác dữ liệu đi qua stored procedure; login ứng dụng chỉ có quyền `EXECUTE` trên schema `dbo` (`database/scripts/01_create_app_login.sql`), không có `SELECT` hay `INSERT` trực tiếp trên bảng. Quy ước chi tiết ở `database/procedures/README.md`:

- Một file một procedure, `CREATE OR ALTER PROCEDURE`, `SET NOCOUNT ON; SET XACT_ABORT ON;`, khối `BEGIN TRY … BEGIN CATCH … THROW`; thao tác nhiều bước bọc trong transaction; ghi nhiều dòng dùng table-valued parameter (thư mục `_types/`).
- Lỗi nghiệp vụ chỉ báo bằng `THROW 50400 | 50401 | 50403 | 50404 | 50409` (không `RAISERROR`); `HttpExceptionFilter` đổi sang HTTP 400, 401, 403, 404, 409.
- SP chỉ đọc và ghi dữ liệu thô; công thức nằm ở `domain/` (G3). Không dùng hàm chỉ có ở SQL Server 2022 (G10).
- Danh sách phân trang, lọc, sắp xếp, tìm kiếm làm ở SQL (SP nhận `@Search`, các bộ lọc, `@SortColumn`, `@SortDesc`, `@Offset`, `@Limit` và trả thêm tổng số dòng).

Danh sách dưới đây sinh từ dòng chú thích đầu mỗi file; mô tả đầy đủ (tham số, mã lỗi, ghi nhật ký) nằm trong file SP.

<!-- BEGIN:procedures -->
Tổng: **97** stored procedure `usp_*` ở **24** thư mục module, cộng **17** kiểu bảng (table-valued parameter) ở `_types/`.

#### `audit/` (2)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Audit_List` | xem nhật ký thao tác có lọc, tìm, sắp xếp, phân trang (F01c / M09, đặc tả E.2, GV-08, AC-ADM-03.1). |
| `usp_Audit_Write` | ghi MỘT dòng nhật ký thao tác (GV-09, đặc tả E.2 "Hệ thống"). |

#### `auth/` (8)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Auth_ChangePassword` | người dùng đổi mật khẩu của mình (F01a, đặc tả 5.1, AC-01.06). |
| `usp_Auth_CreateInitialAdmin` | tạo tài khoản ADMIN ĐẦU TIÊN (CLI `npm run create-admin`, F01a). |
| `usp_Auth_GetCurrentUser` | người dùng + vai trò + phạm vi nhà máy + quyền trong MỘT lần gọi (A6, đặc tả E.2). |
| `usp_Auth_GetUserForLogin` | thông tin để so mật khẩu khi đăng nhập (F01a, đặc tả 5.1). |
| `usp_Auth_IssueRefreshToken` | lưu refresh token mới khi đăng nhập thành công (Q-012, US-ALL-03, AC-ALL-03.1). |
| `usp_Auth_RevokeRefreshToken` | thu hồi MỘT refresh token khi đăng xuất (Q-012, US-ALL-03, AC-ALL-03.4). |
| `usp_Auth_RevokeUserRefreshTokens` | thu hồi MỌI refresh token còn hiệu lực của một người dùng (Q-012, US-ALL-03, AC-ALL-03.5). |
| `usp_Auth_RotateRefreshToken` | xoay vòng refresh token (Q-012, US-ALL-03, AC-ALL-03.2, AC-ALL-03.3). |

#### `block/` (4)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Block_Create` | khóa hàng: kiểm BR-28a rồi tạo lệnh + nhật ký trong MỘT transaction (F06, BR-28, BR-28a, BR-53). |
| `usp_Block_List` | danh sách lệnh khóa hàng, chỉ đọc (F06, US-LOC-02, US-VIE-03; BR-28, đặc tả 5.6, 6.5). |
| `usp_Block_Release` | mở khóa: ghi EndDate, người mở, thời điểm + nhật ký trong MỘT transaction (F06, BR-28, BR-53). |
| `usp_Block_Summary` | số tóm tắt cho 3 thẻ của màn Tồn bị khóa, chỉ đọc (F06, US-LOC-02, US-VIE-03; BR-28). |

#### `config/` (2)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Config_Get` | đọc dòng cấu hình chung cfg_System (ConfigID = 1), chỉ đọc (F02b, BR-12, AC-ADM-05.1). |
| `usp_Config_Update` | ghi cấu hình chung cfg_System (ConfigID = 1) (F02b, US-ADM-05; BR-12, BR-12b, BR-53, AC-ADM-05.1 → .5). |

#### `data-freshness/` (1)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_DataFreshness_Get` | dữ liệu thô để báo "dữ liệu cũ" (BR-48), chỉ đọc. |

#### `delivery-plan/` (3)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_DeliveryPlan_GetWeek` | lưới kế hoạch giao một tuần (Thứ 2 → CN) và phiếu nhận trong tuần (F07, US-SUP-06, US-LOC-01, US-VIE-03; BR-26, BR-26b). |
| `usp_DeliveryPlan_PoOptions` | PO còn lại của một cặp (nhà máy, nguyên liệu) để chọn vào dòng kế hoạch giao (F07, US-LOC-01, AC-LOC-01.1; đặc tả 5.7). |
| `usp_DeliveryPlan_SaveWeek` | lưu thay đổi của lưới kế hoạch giao một tuần + nhật ký trong MỘT transaction (F07, US-SUP-06, US-LOC-01; BR-26 → BR-26d, BR-53). |

#### `demand-override/` (3)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_DemandOverride_Create` | thêm MỘT dòng nhu cầu tháng sửa tay hoặc "bỏ sửa tay" (F04b, US-LOC-03; BR-05a, BR-05b, BR-53). |
| `usp_DemandOverride_History` | lịch sử nhu cầu sửa tay của MỘT cặp (nhà máy, NL), chỉ đọc (F04b, US-LOC-03 AC-LOC-03.4; BR-05a, BR-05b). |
| `usp_DemandOverride_List` | danh sách dòng nhu cầu tháng sửa tay, chỉ đọc (F04b, US-LOC-03, US-VIE-02; BR-05a, đặc tả 5.4). |

#### `factory/` (1)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Factory_List` | danh sách nhà máy có lọc, tìm, sắp xếp, phân trang (A5, E.2 F02; GV-08). |

#### `factory-material/` (2)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_FactoryMaterial_List` | cặp nhà máy – nguyên liệu kèm trạng thái theo dõi (DM-09, BR-31), chỉ đọc; có lọc, tìm, |
| `usp_FactoryMaterial_SetTracking` | bật/tắt theo dõi cặp (nhà máy, NL) (F02b, US-SUP-02; BR-31, BR-52, AC-SUP-02.1 → .3). |

#### `forecast/` (4)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Forecast_ListSelections` | lịch sử chọn file chốt dự báo, chỉ đọc (F03b, US-SUP-11; BR-55, BR-57). |
| `usp_Forecast_ListVersions` | file dự báo đã nạp theo (tháng, nhà máy, ngày bản), chỉ đọc (F03b, US-SUP-11, AC-SUP-11.1; BR-55, BR-56). |
| `usp_Forecast_PreviewReplace` | số dòng dự báo HIỆN CÓ của version (tháng, ngày lập), theo từng nhà máy, chỉ đọc (F03b, Q-077, AC-SUP-03.4; BR-56). |
| `usp_Forecast_SelectFinal` | thêm MỘT dòng chọn file chốt dự báo của (tháng, nhà máy), hoặc "về mặc định" khi @VersionDate = NULL |

#### `import/` (17)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Import_CreateBatch` | tạo MỘT lần nạp (sys_Import_Batch) cho file giao dịch hoặc Forecast (F03b, đặc tả E.2). |
| `usp_Import_FindByChecksum` | lần nạp gần nhất cùng loại file và cùng SHA-256 (chỉ đọc, F03a, plan TASK-B04 F10). |
| `usp_Import_Forecast` | ghi một version Forecast (RM Usage; F03b, BR-14, BR-15b, đặc tả 8.3). |
| `usp_Import_GetLatest` | lần nạp mới nhất của từng loại file (F03b, BR-38; Bảng điều khiển F05 dùng lại), chỉ đọc. |
| `usp_Import_GetPreviousMovement` | số Movement của ngày chốt liền trước @SnapshotDate, cho kiểm chéo POR_EQ_RECEIVE |
| `usp_Import_GetReceiptsBetween` | các phiếu nhận có ngày nhận trong [@FromDate, @ToDate], cho kiểm chéo POR_EQ_RECEIVE |
| `usp_Import_GetReference` | mã tra cứu để kiểm dòng file giao dịch và Forecast (F03b, BR-02, BR-21), chỉ đọc. |
| `usp_Import_ListBatches` | lịch sử nạp: danh sách lần nạp, chỉ đọc (F03b, US-SUP-08, AC-SUP-08.1, GV-08). |
| `usp_Import_ListIssues` | chi tiết một lần nạp và cảnh báo chất lượng của lần nạp đó, chỉ đọc (F03b, US-SUP-08, |
| `usp_Import_LookupReceipts` | ngày nhận đã lưu của các phiếu POR có số trong danh sách (F03b, BR-18, Q-024), chỉ đọc. |
| `usp_Import_MasterData` | ghi một file Master Data trong MỘT transaction (F03a, plan TASK-B04 F1): |
| `usp_Import_Movement` | ghi số MTD của Inventory Movement Report cho một ngày chốt (F03b, BR-15, BR-15a, đặc tả 8.3). |
| `usp_Import_OnHand` | ghi SOH (dòng SUB INV = RAW) của một ngày chốt (F03b, BR-15, BR-15c, đặc tả 8.3). |
| `usp_Import_PoPending` | ghi PO và PAG còn mở của một ngày chốt (F03b, BR-15, BR-19, BR-19b, BR-21, đặc tả 8.3). |
| `usp_Import_PoReceipt` | ghi phiếu nhận (POR) theo khoảng ngày của tên file (F03b, BR-18, BR-18a, đặc tả 8.3). |
| `usp_Import_Transfer` | ghi TO theo kiểu CẬP NHẬT theo khóa (TransferNumber, MaterialID), giữ bản mới nhất (F03b, BR-19a). |
| `usp_Import_WriteQualityIssues` | ghi cảnh báo chất lượng của một lần nạp (sys_Data_Quality_Issue; F03b, BR-15d, BR-21a). |

#### `material/` (3)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Material_List` | danh mục nguyên liệu, chỉ đọc (BR-31), có lọc, tìm, sắp xếp, phân trang (A5, E.2 F02; GV-08). |
| `usp_Material_ListCategories` | các giá trị Category khác nhau của dim_Material, dùng làm ô lọc (BR-32; plan TASK-B03 E3). |
| `usp_Material_UpdateAttributes` | sửa thuộc tính riêng của web trên NL: PIC, số lẻ hiển thị (F02b, BR-31, AC-ADM-05.5). |

#### `nav/` (1)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Nav_Counts` | số đếm cạnh mục thanh bên (B7, AC-LAY-09.x), chỉ đọc. |

#### `position/` (2)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Position_ListSnapshotDates` | các ngày chốt đã nạp On Hand (F04a), mới nhất trước, chỉ đọc. |
| `usp_Position_LoadSnapshot` | dữ liệu THÔ để tính vị thế tại ngày chốt @SnapshotDate (F04a, đặc tả 5.4, E.2), chỉ đọc. |

#### `purchase-need/` (3)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_PurchaseNeed_ChangeStatus` | đổi trạng thái một dòng danh sách cần mua + nhật ký trong MỘT transaction |
| `usp_PurchaseNeed_List` | danh sách cần mua, chỉ đọc (F08b, US-SUP-10; đặc tả 5.9; GV-08). |
| `usp_PurchaseNeed_Upsert` | đưa một cặp (nhà máy, NL) thiếu nguồn vào danh sách cần mua + nhật ký trong MỘT transaction |

#### `purchase-request/` (4)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_PurchaseRequest_ChangeStatus` | đổi trạng thái một đề nghị mua + nhật ký trong MỘT transaction (F08, US-SUP-07; BR-27, BR-27a, BR-53). |
| `usp_PurchaseRequest_Create` | tạo các đề nghị mua + nhật ký trong MỘT transaction (F08, US-SUP-07; BR-27, BR-53, đặc tả 5.8). |
| `usp_PurchaseRequest_GetForExport` | lấy các đề nghị đã chọn để xuất Excel, chỉ đọc (F08, US-SUP-07; BR-27, đặc tả 5.8). |
| `usp_PurchaseRequest_List` | danh sách đề nghị mua, chỉ đọc (F08, US-SUP-07; BR-27, đặc tả 5.8, 6.4). |

#### `report/` (6)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Report_ForecastChanges` | báo cáo R4 "Biến động dự báo" của F10 (M15 mục 4; US-RPT-04, BR-74, BR-75, BR-79, Q-131), chỉ đọc. |
| `usp_Report_ForecastVersions` | danh sách lần nạp Forecast của báo cáo R4 "Biến động dự báo" (M15 mục 4; US-RPT-04, BR-75, BR-79), chỉ đọc. |
| `usp_Report_InboundSchedule` | báo cáo R1 "Lịch nhập" của F10 (M15 mục 4; US-RPT-01, BR-74, BR-75, BR-76), chỉ đọc. |
| `usp_Report_MaterialConsumption` | báo cáo R3 "Tiêu hao" của F10 (M15 mục 4; US-RPT-03, BR-74, BR-75, BR-78), chỉ đọc. |
| `usp_Report_PoTracking` | báo cáo R5 "Theo dõi PO" của F10 (M15 mục 4; US-RPT-05, BR-74, BR-75, BR-77, BR-80), chỉ đọc. |
| `usp_Report_SupplierReceipts` | báo cáo R2 "Nhập theo NCC": từng phiếu nhận trong khoảng ngày, chỉ đọc (M15 mục 4, BR-77, US-RPT-02). |

#### `role/` (5)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Role_Create` | tạo vai trò + quyền + nhật ký trong MỘT transaction (F01c, đặc tả 5.1, A1 → A3; AC-ADM-04.1, .3). |
| `usp_Role_Delete` | xóa vai trò chưa có người dùng + nhật ký trong MỘT transaction (F01c, A4; AC-ADM-04.4, .5). |
| `usp_Role_Get` | một vai trò theo mã, cùng cột với usp_Role_List (F01c). |
| `usp_Role_List` | danh sách vai trò kèm mã quyền đã lưu và số người dùng (đặc tả 5.1 "Danh sách vai trò", E.2; GV-08). |
| `usp_Role_Update` | sửa tên, mô tả, phạm vi và thay toàn bộ quyền của vai trò + nhật ký trong MỘT transaction |

#### `supplier/` (3)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Supplier_List` | danh mục nhà cung cấp, chỉ đọc (BR-31), có lọc, tìm, sắp xếp, phân trang (A5, E.2 F02; GV-08). |
| `usp_Supplier_UpdateLeadTime` | sửa lead time NCC (F02b, BR-31, AC-ADM-05.5). |
| `usp_Supplier_UpdateShortName` | sửa tên viết tắt NCC (Q-130, AC-ADM-05.6). |

#### `system/` (1)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_System_Health` | kiểm sức khỏe CSDL cho GET /api/v1/health (Q-002, Q-N02 (a): mọi câu SELECT đi qua SP). |

#### `threshold/` (3)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Threshold_Delete` | xóa ngưỡng ghi đè của một cặp (F02b, US-SUP-09; BR-12, AC-SUP-09.1 "xóa ghi đè → về mặc định"). |
| `usp_Threshold_List` | ngưỡng ghi đè theo cặp (nhà máy, NL), chỉ đọc (F02b, US-SUP-09; BR-12, BR-12a, BR-35, BR-36a). |
| `usp_Threshold_Upsert` | thêm hoặc sửa ngưỡng ghi đè của một cặp (nhà máy, NL) (F02b, US-SUP-09; BR-12, BR-12a, BR-35, BR-36a, |

#### `transfer/` (2)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_Transfer_GetByNumber` | chi tiết một TO: các dòng (nguyên liệu) của số TO, chỉ đọc (plan TASK-TO, US-TO-03). |
| `usp_Transfer_List` | danh sách TO theo dòng (TransferNumber, MaterialID), chỉ đọc (plan TASK-TO T1, BR-42, BR-46). |

#### `transfer-request/` (10)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_TransferRequest_BeginApprove` | bước 1 của thao tác Đồng ý, chạy TRƯỚC khi gọi ERP (F09, US-SUP-14; BR-67, AC-SUP-14.2, AC-SUP-14.5). |
| `usp_TransferRequest_ChangeStatus` | đổi trạng thái một đề nghị điều chuyển + nhật ký trong MỘT transaction (F09, US-SUP-13; BR-63, BR-65, BR-53). |
| `usp_TransferRequest_ConfirmErpTransfer` | bước cuối của Đồng ý: lưu kết quả ERP trong MỘT transaction (F09, US-SUP-14; BR-67, BR-68, BR-70; |
| `usp_TransferRequest_Create` | tạo MỘT đề nghị điều chuyển + nhật ký trong MỘT transaction (F09, US-SUP-13; BR-63, BR-64, BR-53). |
| `usp_TransferRequest_GetForExport` | lấy các đề nghị điều chuyển đã chọn để xuất Excel, chỉ đọc (F09, US-SUP-13; BR-63, BR-66, AC-SUP-13.6). |
| `usp_TransferRequest_GetTimeline` | dữ liệu thô của dòng thời gian một đề nghị điều chuyển, chỉ đọc (F09, US-SUP-14; AC-SUP-14.25, AC-SUP-14.26, Q-114). |
| `usp_TransferRequest_List` | danh sách đề nghị điều chuyển, chỉ đọc (F09, US-SUP-13; BR-63, BR-66, AC-SUP-13.9, AC-SUP-13.10). |
| `usp_TransferRequest_ListMatchCandidates` | dòng TO thật có thể khớp một đề nghị điều chuyển, chỉ đọc (F09, US-SUP-13; BR-65, AC-SUP-13.7). |
| `usp_TransferRequest_LoadSuggestionData` | dữ liệu THÔ để đề xuất nguồn điều chuyển cho MỘT nguyên liệu ở mọi nhà máy tại ngày chốt |
| `usp_TransferRequest_LogErpFailure` | ghi một lần gửi ERP thất bại, KHÔNG đổi trạng thái đề nghị (F09, US-SUP-14; BR-68, AC-SUP-14.8 → .10, Q-108). |

#### `user/` (7)

| Procedure | Mô tả (dòng đầu chú thích trong file) |
|---|---|
| `usp_User_Create` | tạo tài khoản + nhà máy gán + nhật ký trong MỘT transaction (F01b, đặc tả 5.1, GV-09). |
| `usp_User_Delete` | xóa tài khoản CHƯA có dữ liệu (D3, đặc tả 3.3, 5.1; plan TASK-B02 D1, D9) trong MỘT transaction. |
| `usp_User_Get` | một tài khoản theo UserID, cùng dạng dòng với usp_User_List (F01b). |
| `usp_User_List` | danh sách tài khoản có lọc, tìm, sắp xếp, phân trang (F01b, đặc tả 5.1, E.2, GV-08). |
| `usp_User_SetFactories` | thay toàn bộ nhà máy gán của một tài khoản + nhật ký trong MỘT transaction (F01b). |
| `usp_User_SetPassword` | người có quyền user.update đặt lại mật khẩu cho tài khoản khác (Q-052, F01b) + nhật ký |
| `usp_User_Update` | sửa họ tên, email, vai trò, trạng thái (khóa / mở khóa) + nhật ký trong MỘT transaction (F01b). |

#### `_types/` (kiểu bảng dùng làm tham số bảng)

| Kiểu | Mô tả |
|---|---|
| `dbo.DeliveryPlanChangeList` | các thay đổi của lưới kế hoạch giao tuần (TVP cho usp_DeliveryPlan_SaveWeek, F07). |
| `dbo.IdList` | danh sách mã số nguyên (table-valued parameter), ví dụ danh sách nhà máy gán cho tài khoản (F01b). |
| `dbo.ImportForecastList` | các ô nhu cầu (nhà máy × NL) của một version Forecast (TVP, F03b). |
| `dbo.ImportMovementList` | các dòng số MTD của file Inventory Movement Report (TVP, F03b). |
| `dbo.ImportNewSupplierList` | NCC có trong file PO Pending mà chưa có trong danh mục: được tự tạo (BR-21, TVP, F03b). |
| `dbo.ImportPoPendingList` | các dòng PO / PAG còn mở của file PO Pending (TVP, F03b). |
| `dbo.ImportPoReceiptList` | các dòng phiếu nhận (POR) của file PO receipt (TVP, F03b). |
| `dbo.ImportQualityIssueList` | cảnh báo chất lượng của một lần nạp (kiểm chéo BR-15d, cặp ngoài Plant Items BR-21a; TVP, F03b). |
| `dbo.ImportReceiptNumberList` | danh sách số POR cần tra ngày nhận đã lưu (TVP, F03b, Q-024). |
| `dbo.ImportSohList` | các dòng SOH (SUB INV = RAW) của file On Hand đã kiểm, đã tra mã, đã làm tròn kg (TVP, F03b). |
| `dbo.ImportTransferList` | các dòng TO (số TO, NL) của file TransferOrderInquiry (TVP, F03b). |
| `dbo.MasterItemList` | các dòng sheet "Items" của Master Data (TVP cho usp_Import_MasterData, F03a). |
| `dbo.MasterPlantItemList` | các dòng sheet "Plant Items" (cặp mã kho – mã NL) của Master Data (TVP, F03a). |
| `dbo.MasterPlantList` | các dòng sheet "Plants" của Master Data (TVP cho usp_Import_MasterData, F03a). |
| `dbo.MasterVendorList` | các dòng sheet "Vendors" của Master Data (TVP cho usp_Import_MasterData, F03a). |
| `dbo.PermissionCodeList` | danh sách mã quyền (table-valued parameter) của một vai trò (F01c, A1). |
| `dbo.PurchaseRequestLineList` | các dòng đề nghị mua cần tạo (TVP cho usp_PurchaseRequest_Create, F08). |
<!-- END:procedures -->

## 6. Dữ liệu khởi tạo (seed)

Thư mục `database/seed/` gồm hai file chạy theo thứ tự tên:

| File | Nội dung |
|---|---|
| `01_cfg_System.sql` | Một dòng tham số chung `cfg_System` (ngưỡng cảnh báo, số ngày chuẩn của tháng, mốc PO trễ, cờ BR-48 → BR-51…) |
| `02_sys_Role.sql` | 4 vai trò khởi tạo (`ADMIN`, `PLANNER`, `FACTORY`, `VIEWER`) và các dòng quyền của chúng (mã quyền thuộc danh mục 36 mã ở `server/src/modules/auth/domain/permissions.ts`; ma trận ở `docs/domain/roles-permissions.md`) |

Không có tài khoản người dùng nào trong seed: tài khoản `ADMIN` đầu tiên tạo bằng lệnh `npm run create-admin` (xem `README.md`). Nhà máy, nguyên liệu, nhà cung cấp nạp từ file Master Data qua màn **Nạp dữ liệu**.

## 7. Migration: vai trò và vì sao dựng mới không chạy

`database/migrations/` có 12 file `001` → `012`. Chúng **đã được gộp sẵn** vào `PremixTrack_V3_Schema.sql` (bảng, cột, ràng buộc) và `database/seed/` (mã quyền, dòng cấu hình). Hệ quả:

- **Dựng database mới**: chỉ chạy schema → login → seed → procedures (`database/scripts/run-sql.ps1`). **Không chạy migration nào**: nội dung của chúng đã có sẵn trong schema và seed (các migration viết theo kiểu chạy lại được nên chạy thừa không hỏng, nhưng không có tác dụng và không cần).
- **Nâng cấp database đã dựng từ bản trước** (ví dụ DB dựng từ baseline cũ hơn): sao lưu, rồi chạy các migration còn thiếu đúng thứ tự số; đầu mỗi file ghi nội dung, cách hoàn tác và điều kiện chạy.
- Từ nay mọi thay đổi schema thêm migration `013`, `014`… **và** sửa đồng thời schema, ERD, `baseline.json` (skill `change-database`); ngoài ra không sửa migration đã chạy.

| Migration | Nội dung |
|---|---|
| 001 | Cột `cfg_System.TransitAlertDays` (cờ TO đi đường lâu) |
| 002 | Mã quyền `transfer.view` |
| 003 | Ma trận quyền mới (đặc tả 3.3b) |
| 004 | Bảng `fact_Purchase_Need` (danh sách cần mua) |
| 005 | Mã quyền `purchase-need.*` |
| 006 | Bảng `sys_Refresh_Token` |
| 007 | Bảng `cfg_Forecast_Selection` (file chốt dự báo) |
| 008 | ADMIN có đủ mọi quyền |
| 009 | Bảng `fact_Transfer_Request`, cột `cfg_System.TransferLeadDays`, mã quyền `transfer-request.*` |
| 010 | Cột `PlannedShipDate`, loại lần nạp `ERP_API` (Đồng ý tạo TO) |
| 011 | Mã quyền `report.view` |
| 012 | Cột `dim_Supplier.ShortName` (tên viết tắt NCC) |

## 8. Sinh lại các phần tự động

Các phần có thẻ `<!-- BEGIN:… -->` / `<!-- END:… -->` (số liệu, ERD quan hệ, từ điển dữ liệu, danh sách procedure) do script Node không dùng thư viện ngoài sinh ra:

```powershell
node database/scripts/gen-data-dictionary.mjs           # ghi lại các phần tự động trong file này
node database/scripts/gen-data-dictionary.mjs --check   # không ghi; mã thoát 1 nếu file đã lệch schema hoặc SP
```

Script chỉ đọc `database/schema/PremixTrack_V3_Schema.sql` và `database/procedures/**/*.sql`, không kết nối SQL Server. Sau khi đổi schema hoặc thêm procedure, chạy lại lệnh đầu rồi commit file này cùng thay đổi. Phần nằm ngoài các thẻ viết tay.
