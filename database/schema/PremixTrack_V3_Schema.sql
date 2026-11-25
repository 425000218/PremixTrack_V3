-- ============================================================================
-- PREMIXTRACK BẢN 3 — DATABASE PremixTrack_V3 (SQL Server 2019, COMPATIBILITY_LEVEL = 150)
-- Baseline chép nguyên từ PremixTrack-FE database/lean/PremixTrack_Lean_Schema.sql (schema V2, 23 bảng),
-- GIỮ NGUYÊN tên bảng, tên cột, ràng buộc (K3). Chỉnh theo đặc tả Phụ lục A (chủ dự án duyệt 15/10/2026):
--   A.4  thêm sys_Audit_Log (GV-09)                       A.5  chú thích 2019, COMPATIBILITY_LEVEL = 150
--   A.6  đổi tên DB thành PremixTrack_V3                   A.8  TypeORM synchronize: false (không ở file này)
--   A.11 cfg_System thêm UnusedStockDays, ReorderCoverDays, UsageDeviationPct, StaleDataDays (BR-49 → BR-51, BR-48)
--   A.12 dim_Factory_Material thêm IsActive (BR-31a)       Seed (tham số mặc định, vai trò, quyền) tách ra database/seed/.
--   F09  fact_Transfer_Request + cfg_System.TransferLeadDays (BR-60 → BR-66, TASK-TR, migration 009).
--   F09  fact_Transfer_Request.PlannedShipDate, CK_Batch_Type thêm ERP_API (BR-67 → BR-70, TASK-tao-to, migration 010).
-- Máy chủ có thể là SQL Server 2022 nhưng KHÔNG dùng hàm chỉ có ở 2022 (GREATEST, LEAST, DATETRUNC, ... — G10).
-- Số CHECK / FK / UNIQUE phải khớp database/baseline.json (G2; test server/tests/unit/schemaBaseline.test.ts).
--
-- Phạm vi: theo dõi tồn kho (Kg), PO còn lại, phiếu nhận hàng, điều chuyển nội bộ,
--          kế hoạch giao hàng. KHÔNG có dữ liệu giá.
-- Nguồn dữ liệu (DEC-10, BR-15): Master Data.xlsx + 5 file ERP mỗi ngày chốt
--   (On Hand, Inventory Movement Report, PO Pending, PO receipt, TransferOrderInquiry)
--   + file Forecast (RM Usage). Không dùng Combined_Position.
--
-- Nguyên tắc thiết kế:
--   1. Khóa số (INT/BIGINT IDENTITY) làm PK; mã nghiệp vụ là UNIQUE.
--      Mọi bảng khác tham chiếu bằng khóa số.
--   2. Mỗi khái niệm một tên cột. Mọi lượng đều là Kg, đặt tên *QtyKg,
--      lưu SỐ NGUYÊN DECIMAL(18,0) (DM-18: không lấy số thập phân; bộ nạp làm tròn, Q-023).
--   3. Không lưu giá trị tính được (DOI, ngày cạn kho, thiếu hụt, số phát sinh từng ngày...) (BR-13).
--   4. Snapshot theo "ngày chốt" C = D-1 (SnapshotDate), không dùng GETDATE() (BR-15e).
--   5. Script KHÔNG có lệnh DROP. Chạy một lần trên database mới.
--
-- Chạy bằng sqlcmd: LUÔN thêm -f 65001 (file UTF-8, có chuỗi tiếng Việt trong CHECK) — G1.
-- Cách chạy và thứ tự: database/scripts/run-sql.ps1, docs/operations/local-development.md.
-- ============================================================================

SET QUOTED_IDENTIFIER ON;   -- bắt buộc cho chỉ mục duy nhất có điều kiện (UX_Plan_Key)
SET ANSI_NULLS ON;
GO

IF DB_ID(N'PremixTrack_V3') IS NULL
    CREATE DATABASE PremixTrack_V3 COLLATE Vietnamese_100_CI_AS_SC_UTF8;  -- sắp xếp tiếng Việt, quy tắc bản 100
GO

-- A.5: mức tương thích SQL Server 2019 dù máy chủ là 2022 (Architechture.md "SQL Server 2019").
ALTER DATABASE PremixTrack_V3 SET COMPATIBILITY_LEVEL = 150;
-- DM-21 (FE): lệnh đọc không chờ transaction đang ghi (RCSI); ANSI_NULLS, QUOTED_IDENTIFIER bật cả ở mức database.
ALTER DATABASE PremixTrack_V3 SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
ALTER DATABASE PremixTrack_V3 SET ANSI_NULLS ON;
ALTER DATABASE PremixTrack_V3 SET QUOTED_IDENTIFIER ON;
-- DM-22 (FE): không có lịch sao lưu log → SIMPLE; sao lưu full chạy tay.
ALTER DATABASE PremixTrack_V3 SET RECOVERY SIMPLE;
GO

USE PremixTrack_V3;
GO

-- Chỉ chạy trên database mới: đã có bảng thì dừng, không đụng dữ liệu.
IF OBJECT_ID(N'dbo.dim_Factory', N'U') IS NOT NULL
    THROW 50409, N'Database PremixTrack_V3 đã có bảng; schema chỉ chạy một lần trên DB mới (đổi schema: database/migrations/).', 1;
GO

BEGIN TRY
BEGIN TRANSACTION;

-- ============================================================================
-- NHÓM 1: DANH MỤC (dim_*) — nạp từ Master Data, chỉ đọc trên web trừ thuộc tính riêng (BR-31)
-- ============================================================================

-- 1.1 Nhà máy (sheet "Plants"). FactoryCode = "Mã nhà máy"; WarehouseCode = "Org codes".
--     Một nhà máy một kho (Q-019); bộ nạp tra mã kho trong file ERP (Org code / Warehouse / WH)
--     theo WarehouseCode để ra FactoryID (BR-02).
CREATE TABLE dbo.dim_Factory (
    FactoryID      INT IDENTITY(1,1) NOT NULL,
    FactoryCode    NVARCHAR(10)  NOT NULL,               -- "Mã nhà máy"
    WarehouseCode  NVARCHAR(10)  NOT NULL,               -- "Org codes"
    FactoryName    NVARCHAR(200) NULL,
    Region         NVARCHAR(10)  NOT NULL,               -- SOUTH / NORTH / CENTRAL
    PlantType      NVARCHAR(20)  NULL,                   -- "Type": Feed / Aqua (DM-06)
    IsActive       BIT           NOT NULL CONSTRAINT DF_dim_Factory_IsActive DEFAULT 1,
    CONSTRAINT PK_dim_Factory          PRIMARY KEY (FactoryID),
    CONSTRAINT UQ_dim_Factory_Code     UNIQUE (FactoryCode),
    CONSTRAINT UQ_dim_Factory_WhCode   UNIQUE (WarehouseCode),
    CONSTRAINT CK_dim_Factory_Code     CHECK (LEN(LTRIM(RTRIM(FactoryCode))) > 0),
    CONSTRAINT CK_dim_Factory_WhCode   CHECK (LEN(LTRIM(RTRIM(WarehouseCode))) > 0),
    CONSTRAINT CK_dim_Factory_Region   CHECK (Region IN (N'SOUTH', N'NORTH', N'CENTRAL'))
);

-- 1.2 Nguyên liệu (sheet "Items"). MaterialCode là chuỗi (giữ số 0 đầu).
--     Category và MaterialGroup ("Nhóm") đều dùng để lọc (BR-32, DM-07).
--     BagKg = "Bao (kg)"; NULL = hàng xá.
--     PIC, DisplayDecimals là thuộc tính riêng của web (BR-31).
CREATE TABLE dbo.dim_Material (
    MaterialID       INT IDENTITY(1,1) NOT NULL,
    MaterialCode     NVARCHAR(20)  NOT NULL,             -- "Item code"
    MaterialName     NVARCHAR(250) NOT NULL,
    Category         NVARCHAR(50)  NOT NULL,             -- Vitamin, Khoáng vi lượng, Enzyme...
    MaterialGroup    NVARCHAR(20)  NOT NULL,             -- "Nhóm": Premix / Ngoài premix
    PackingSpec      NVARCHAR(50)  NULL,                 -- "Quy cách": Bao 25kg, Xá (cân xe)
    BagKg            DECIMAL(9,0)  NULL,                 -- kg mỗi bao; NULL = hàng xá
    ItemType         NVARCHAR(10)  NULL,                 -- "Item type": RAW
    PIC              NVARCHAR(100) NULL,                 -- người phụ trách
    DisplayDecimals  TINYINT       NOT NULL CONSTRAINT DF_dim_Material_Decimals DEFAULT 0,  -- Q-023
    IsActive         BIT           NOT NULL CONSTRAINT DF_dim_Material_IsActive DEFAULT 1,
    CONSTRAINT PK_dim_Material       PRIMARY KEY (MaterialID),
    CONSTRAINT UQ_dim_Material_Code  UNIQUE (MaterialCode),
    CONSTRAINT CK_dim_Material_Code  CHECK (LEN(LTRIM(RTRIM(MaterialCode))) > 0),
    CONSTRAINT CK_dim_Material_Group CHECK (MaterialGroup IN (N'Premix', N'Ngoài premix')),
    CONSTRAINT CK_dim_Material_Bag   CHECK (BagKg IS NULL OR BagKg > 0),
    CONSTRAINT CK_dim_Material_Dec   CHECK (DisplayDecimals BETWEEN 0 AND 3)
);

-- 1.3 Nhà cung cấp (sheet "Vendors"). SupplierType suy từ tiền tố VendorGroup:
--     LOC_ -> LOCAL, FOR_ -> IMPORT (bộ nạp suy, DM-08). NCC mới trong file giao dịch được tự tạo (BR-21).
--     LeadTimeDays là thuộc tính riêng của web, dùng cho "ngày muộn nhất phải đặt".
CREATE TABLE dbo.dim_Supplier (
    SupplierID     INT IDENTITY(1,1) NOT NULL,
    SupplierCode   NVARCHAR(20)  NOT NULL,               -- "Vendor account"
    SupplierName   NVARCHAR(250) NOT NULL,
    VendorGroup    NVARCHAR(20)  NULL,                   -- "Group": LOC_RM, FOR_NRM...
    Country        NVARCHAR(50)  NULL,
    SupplierType   NVARCHAR(10)  NOT NULL CONSTRAINT DF_dim_Supplier_Type DEFAULT N'LOCAL',
    LeadTimeDays   SMALLINT      NULL,
    IsActive       BIT           NOT NULL CONSTRAINT DF_dim_Supplier_IsActive DEFAULT 1,
    ShortName      NVARCHAR(30)  NULL,                   -- tên viết tắt hiển thị ở ô hẹp (Q-130); thuộc tính riêng của web, nạp Master không ghi đè
    CONSTRAINT PK_dim_Supplier       PRIMARY KEY (SupplierID),
    CONSTRAINT UQ_dim_Supplier_Code  UNIQUE (SupplierCode),
    CONSTRAINT CK_dim_Supplier_Type  CHECK (SupplierType IN (N'LOCAL', N'IMPORT')),
    CONSTRAINT CK_dim_Supplier_Lead  CHECK (LeadTimeDays IS NULL OR LeadTimeDays BETWEEN 0 AND 365),
    CONSTRAINT CK_dim_Supplier_ShortName CHECK (ShortName IS NULL OR LEN(LTRIM(RTRIM(ShortName))) > 0)
);
-- Tên viết tắt không trùng giữa các NCC (chỉ xét dòng có giá trị).
CREATE UNIQUE NONCLUSTERED INDEX UX_dim_Supplier_ShortName ON dbo.dim_Supplier (ShortName) WHERE ShortName IS NOT NULL;

-- 1.4 Cặp nhà máy - nguyên liệu được theo dõi (sheet "Plant Items", DM-09).
--     Cặp có ở đây mà không có dòng On Hand => SOH = 0 (BR-15c).
--     IsTracked: web bật/tắt theo dõi (BR-31).
--     IsActive (bản 3, Phụ lục A.12): cặp ngưng dùng theo Master (BR-31a), tách khỏi IsTracked do người dùng bật/tắt.
CREATE TABLE dbo.dim_Factory_Material (
    FactoryID   INT NOT NULL,
    MaterialID  INT NOT NULL,
    IsTracked   BIT NOT NULL CONSTRAINT DF_FacMat_IsTracked DEFAULT 1,
    IsActive    BIT NOT NULL CONSTRAINT DF_FacMat_IsActive  DEFAULT 1,
    CONSTRAINT PK_dim_Factory_Material PRIMARY KEY (FactoryID, MaterialID),
    CONSTRAINT FK_FacMat_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_FacMat_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID)
);

-- 1.5 Nguyên liệu thay thế  [TÙY CHỌN - phục vụ thuật toán gợi ý sau này]
CREATE TABLE dbo.dim_Material_Substitution (
    SubstitutionID     INT IDENTITY(1,1) NOT NULL,
    PrimaryMaterialID  INT           NOT NULL,
    AltMaterialID      INT           NOT NULL,
    SubstitutionRatio  DECIMAL(8,4)  NOT NULL CONSTRAINT DF_Sub_Ratio DEFAULT 1,
    PriorityOrder      TINYINT       NOT NULL CONSTRAINT DF_Sub_Priority DEFAULT 1,
    IsActive           BIT           NOT NULL CONSTRAINT DF_Sub_IsActive DEFAULT 1,
    CONSTRAINT PK_dim_Material_Substitution PRIMARY KEY (SubstitutionID),
    CONSTRAINT FK_Sub_Primary FOREIGN KEY (PrimaryMaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Sub_Alt     FOREIGN KEY (AltMaterialID)     REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT UQ_Sub_Pair    UNIQUE (PrimaryMaterialID, AltMaterialID),
    CONSTRAINT CK_Sub_Ratio   CHECK (SubstitutionRatio > 0),
    CONSTRAINT CK_Sub_NotSame CHECK (PrimaryMaterialID <> AltMaterialID)
);

-- ============================================================================
-- NHÓM 2: NGƯỜI DÙNG & HỆ THỐNG (sys_*)
-- ============================================================================

-- 2.0 Vai trò (DM-27, TASK-039): ADMIN tạo, sửa, xóa vai trò; mã là khóa, không đổi. FactoryScope: ALL = mọi nhà máy,
--     ASSIGNED = chỉ nhà máy trong sys_User_Factory. ADMIN (IsSystem = 1) luôn đủ quyền trong code, không sửa, không xóa.
CREATE TABLE dbo.sys_Role (
    RoleCode      NVARCHAR(30)  NOT NULL,
    RoleName      NVARCHAR(100) NOT NULL,
    Description   NVARCHAR(250) NULL,
    FactoryScope  NVARCHAR(10)  NOT NULL CONSTRAINT DF_sys_Role_Scope    DEFAULT N'ALL',
    IsSystem      BIT           NOT NULL CONSTRAINT DF_sys_Role_IsSystem DEFAULT 0,
    CreatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_sys_Role_Created  DEFAULT SYSUTCDATETIME(),
    UpdatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_sys_Role_Updated  DEFAULT SYSUTCDATETIME(),
    UpdatedBy     INT           NULL,                   -- khóa ngoại FK_sys_Role_User thêm sau sys_User
    CONSTRAINT PK_sys_Role       PRIMARY KEY (RoleCode),
    CONSTRAINT UQ_sys_Role_Name  UNIQUE (RoleName),
    -- Mã: chữ hoa không dấu, số, gạch dưới; bắt đầu bằng chữ; 2–30 ký tự (so nhị phân để không khớp chữ thường)
    CONSTRAINT CK_sys_Role_Code  CHECK (LEN(RoleCode) BETWEEN 2 AND 30
                                        AND RoleCode COLLATE Latin1_General_BIN LIKE N'[A-Z]%'
                                        AND RoleCode COLLATE Latin1_General_BIN NOT LIKE N'%[^A-Z0-9_]%'),
    CONSTRAINT CK_sys_Role_Scope CHECK (FactoryScope IN (N'ALL', N'ASSIGNED'))
);

-- 2.0a Quyền của vai trò. Danh mục mã quyền nằm ở code (server/src/modules/auth/domain/permissions.ts), không có bảng riêng.
CREATE TABLE dbo.sys_Role_Permission (
    RoleCode        NVARCHAR(30) NOT NULL,
    PermissionCode  NVARCHAR(50) NOT NULL,
    CONSTRAINT PK_sys_Role_Permission PRIMARY KEY (RoleCode, PermissionCode),
    CONSTRAINT FK_RolePerm_Role FOREIGN KEY (RoleCode) REFERENCES dbo.sys_Role(RoleCode) ON DELETE CASCADE
);

-- 2.1 Người dùng. KHÔNG lưu mật khẩu dạng đọc được; chỉ lưu hash (bcrypt). Một người một vai trò (sys_Role).
CREATE TABLE dbo.sys_User (
    UserID        INT IDENTITY(1,1) NOT NULL,
    Username      NVARCHAR(50)  NOT NULL,
    PasswordHash  NVARCHAR(255) NOT NULL,
    FullName      NVARCHAR(150) NOT NULL,
    Email         NVARCHAR(200) NULL,
    RoleCode      NVARCHAR(30)  NOT NULL CONSTRAINT DF_sys_User_Role DEFAULT N'VIEWER',
    IsActive      BIT           NOT NULL CONSTRAINT DF_sys_User_IsActive DEFAULT 1,
    CreatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_sys_User_Created DEFAULT SYSUTCDATETIME(),
    UpdatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_sys_User_Updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_sys_User          PRIMARY KEY (UserID),
    CONSTRAINT UQ_sys_User_Username UNIQUE (Username),
    CONSTRAINT FK_sys_User_Role     FOREIGN KEY (RoleCode) REFERENCES dbo.sys_Role(RoleCode)
);
ALTER TABLE dbo.sys_Role ADD CONSTRAINT FK_sys_Role_User FOREIGN KEY (UpdatedBy) REFERENCES dbo.sys_User(UserID);

-- 2.2 Phạm vi nhà máy của người dùng
CREATE TABLE dbo.sys_User_Factory (
    UserID     INT NOT NULL,
    FactoryID  INT NOT NULL,
    CONSTRAINT PK_sys_User_Factory PRIMARY KEY (UserID, FactoryID),
    CONSTRAINT FK_UserFactory_User    FOREIGN KEY (UserID)    REFERENCES dbo.sys_User(UserID) ON DELETE CASCADE,
    CONSTRAINT FK_UserFactory_Factory FOREIGN KEY (FactoryID) REFERENCES dbo.dim_Factory(FactoryID)
);

-- 2.3 Lịch sử mỗi lần nạp file: MỖI FILE MỘT LẦN NẠP (DM-14).
--     BatchType: MASTER (Master Data), ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER, FORECAST.
--     SnapshotDate = ngày chốt C (= D-1 với file "Cut off 06h D"; BR-15e).
--     CutoffDate   = ngày cut-off D ghi trên tên file; NULL nếu file không có (Master, POR, TO, Forecast).
--     PeriodMonth  = ngày đầu tháng; bắt buộc với FORECAST (tháng của nhu cầu, BR-15b).
--     FileChecksum = SHA-256 (hex) của file gốc, để nhận ra file nạp lại.
CREATE TABLE dbo.sys_Import_Batch (
    BatchID       INT IDENTITY(1,1) NOT NULL,
    BatchType     NVARCHAR(12)  NOT NULL,
    SnapshotDate  DATE          NOT NULL,
    CutoffDate    DATE          NULL,
    PeriodMonth   DATE          NULL,
    FileName      NVARCHAR(255) NOT NULL,
    FileChecksum  NVARCHAR(64)  NULL,
    TotalRows     INT           NOT NULL CONSTRAINT DF_Batch_Total DEFAULT 0,
    ValidRows     INT           NOT NULL CONSTRAINT DF_Batch_Valid DEFAULT 0,
    ErrorRows     INT           NOT NULL CONSTRAINT DF_Batch_Error DEFAULT 0,
    ImportedBy    INT           NOT NULL,
    ImportedAt    DATETIME2(0)  NOT NULL CONSTRAINT DF_Batch_At DEFAULT SYSUTCDATETIME(),
    Notes         NVARCHAR(500) NULL,
    CONSTRAINT PK_sys_Import_Batch PRIMARY KEY (BatchID),
    CONSTRAINT FK_Batch_User FOREIGN KEY (ImportedBy) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Batch_Type    CHECK (BatchType IN (N'MASTER', N'ONHAND', N'MOVEMENT', N'PO_PENDING',
                                                     N'POR', N'TRANSFER', N'FORECAST', N'ERP_API')),
    CONSTRAINT CK_Batch_Rows    CHECK (ValidRows + ErrorRows <= TotalRows),
    CONSTRAINT CK_Batch_Month   CHECK (PeriodMonth IS NULL OR DAY(PeriodMonth) = 1),
    CONSTRAINT CK_Batch_FcMonth CHECK (BatchType <> N'FORECAST' OR PeriodMonth IS NOT NULL),
    CONSTRAINT CK_Batch_Cutoff  CHECK (CutoffDate IS NULL OR CutoffDate = DATEADD(DAY, 1, SnapshotDate))
);

-- 2.4 Kết quả kiểm tra chất lượng khi nạp (DM-15): kiểm chéo BR-15d, cặp thiếu trong Plant Items (BR-21a)...
--     Ghi cảnh báo, không chặn nạp. FactoryID, MaterialID NULL khi vấn đề không thuộc một cặp.
CREATE TABLE dbo.sys_Data_Quality_Issue (
    IssueID     BIGINT IDENTITY(1,1) NOT NULL,
    BatchID     INT            NOT NULL,
    RuleCode    NVARCHAR(30)   NOT NULL,                 -- ví dụ MOV_BALANCE, CLOSED_EQ_SOH, POR_EQ_RECEIVE
    Severity    NVARCHAR(10)   NOT NULL,
    FactoryID   INT            NULL,
    MaterialID  INT            NULL,
    Detail      NVARCHAR(1000) NULL,
    CONSTRAINT PK_sys_Data_Quality_Issue PRIMARY KEY (IssueID),
    CONSTRAINT FK_DQ_Batch    FOREIGN KEY (BatchID)    REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT FK_DQ_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_DQ_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT CK_DQ_Severity CHECK (Severity IN (N'INFO', N'WARNING', N'ERROR'))
);
CREATE NONCLUSTERED INDEX IX_DQ_Batch ON dbo.sys_Data_Quality_Issue (BatchID, RuleCode);

-- 2.5 Nhật ký thao tác (bản 3, Phụ lục A.4, GV-09, skill.md mục 5): ai, khi nào, hành động, đối tượng, kết quả.
--     KHÔNG ghi mật khẩu, hash, token. Chỉ thêm dòng (ghi qua usp_Audit_Write trong cùng transaction với thao tác).
--     UserID NULL khi đăng nhập sai bằng tên không tồn tại; Username giữ tên đã nhập để tra cứu.
--     Có khóa ngoại tới sys_User: tài khoản đã có nhật ký tính là "có dữ liệu" khi xóa tài khoản (đặc tả 8.2, D3).
CREATE TABLE dbo.sys_Audit_Log (
    AuditID     BIGINT IDENTITY(1,1) NOT NULL,
    OccurredAt  DATETIME2(0)   NOT NULL CONSTRAINT DF_Audit_At DEFAULT SYSUTCDATETIME(),
    UserID      INT            NULL,
    Username    NVARCHAR(50)   NULL,
    Action      NVARCHAR(50)   NOT NULL,                 -- ví dụ auth.login, user.create, block.release
    EntityType  NVARCHAR(50)   NULL,                     -- ví dụ sys_User, fact_Inventory_Block
    EntityKey   NVARCHAR(100)  NULL,                     -- khóa của đối tượng (ID, mã)
    Result      NVARCHAR(10)   NOT NULL,                 -- SUCCESS / FAILURE
    Detail      NVARCHAR(1000) NULL,
    IpAddress   NVARCHAR(45)   NULL,                     -- đủ cho IPv6
    CONSTRAINT PK_sys_Audit_Log  PRIMARY KEY (AuditID),
    CONSTRAINT FK_Audit_User     FOREIGN KEY (UserID) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Audit_Action   CHECK (LEN(LTRIM(RTRIM(Action))) > 0),
    CONSTRAINT CK_Audit_Result   CHECK (Result IN (N'SUCCESS', N'FAILURE'))
);
CREATE NONCLUSTERED INDEX IX_Audit_At   ON dbo.sys_Audit_Log (OccurredAt);
CREATE NONCLUSTERED INDEX IX_Audit_User ON dbo.sys_Audit_Log (UserID, OccurredAt);

-- 2.6 Refresh token (bản 3, Q-012 Hybrid, US-ALL-03, migration 006). Chỉ lưu SHA-256 (hex 64 ký tự) của chuỗi ngẫu nhiên 32 byte, KHÔNG lưu token.
--     Xoay vòng: mỗi lần refresh đánh dấu UsedAt của dòng cũ và thêm dòng mới; token đã dùng bị trình lại thì thu hồi mọi dòng của người dùng
--     (RevokedAt). Mốc thời gian do app truyền vào (G9), SP không tự lấy giờ. Chưa có dọn dòng hết hạn (chưa có số đo).
CREATE TABLE dbo.sys_Refresh_Token (
    TokenID    BIGINT IDENTITY(1,1) NOT NULL,
    UserID     INT          NOT NULL,
    TokenHash  CHAR(64)     NOT NULL,
    IssuedAt   DATETIME2(0) NOT NULL CONSTRAINT DF_Refresh_Issued DEFAULT SYSUTCDATETIME(),
    ExpiresAt  DATETIME2(0) NOT NULL,
    UsedAt     DATETIME2(0) NULL,
    RevokedAt  DATETIME2(0) NULL,
    IpAddress  NVARCHAR(45) NULL,
    CONSTRAINT PK_sys_Refresh_Token PRIMARY KEY (TokenID),
    CONSTRAINT UQ_Refresh_Hash      UNIQUE (TokenHash),
    CONSTRAINT FK_Refresh_User      FOREIGN KEY (UserID) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Refresh_Expiry    CHECK (ExpiresAt > IssuedAt)
);
CREATE NONCLUSTERED INDEX IX_Refresh_User ON dbo.sys_Refresh_Token (UserID);

-- ============================================================================
-- NHÓM 3: CẤU HÌNH (cfg_*)
-- ============================================================================

-- 3.1 Tham số chung: MỘT dòng duy nhất, mỗi tham số một cột đúng kiểu (BR-12).
--     Dạng một dòng cho phép ép ràng buộc giữa các cột (CRITICAL < WARNING < OVERSTOCK).
--     MinActiveDays, ActualWindowDays: mặc định tạm (3 và 14), CHỜ NGƯỜI DÙNG XÁC NHẬN (Q-006).
--     DM-25 (TASK-034): PoLateMonths, PoAgeReference = ngưỡng tuổi và mốc tính tuổi "PO trễ hạn nhận" (BR-19c, Q-047).
CREATE TABLE dbo.cfg_System (
    ConfigID               TINYINT       NOT NULL CONSTRAINT DF_cfg_System_ID      DEFAULT 1,
    StandardMonthDays      SMALLINT      NOT NULL CONSTRAINT DF_cfg_StdDays        DEFAULT 28,
    CriticalDays           DECIMAL(6,1)  NOT NULL CONSTRAINT DF_cfg_Critical       DEFAULT 7,
    WarningDays            DECIMAL(6,1)  NOT NULL CONSTRAINT DF_cfg_Warning        DEFAULT 15,
    OverstockDays          DECIMAL(6,1)  NOT NULL CONSTRAINT DF_cfg_Overstock      DEFAULT 75,
    OverstockDaysLowUsage  DECIMAL(6,1)  NOT NULL CONSTRAINT DF_cfg_OverstockLow   DEFAULT 90,
    LowUsageKgPerMonth     DECIMAL(18,0) NOT NULL CONSTRAINT DF_cfg_LowUsage       DEFAULT 1000,
    MinActiveDays          TINYINT       NOT NULL CONSTRAINT DF_cfg_MinActive      DEFAULT 3,
    ActualWindowDays       TINYINT       NOT NULL CONSTRAINT DF_cfg_Window         DEFAULT 14,
    PoLateMonths           TINYINT       NOT NULL CONSTRAINT DF_cfg_PoLate         DEFAULT 3,          -- tháng dương lịch
    PoAgeReference         NVARCHAR(10)  NOT NULL CONSTRAINT DF_cfg_PoAgeRef       DEFAULT N'SNAPSHOT', -- SNAPSHOT (ngày chốt C) / TODAY
    DeliveryDays           DECIMAL(6,1)  NOT NULL CONSTRAINT DF_cfg_DeliveryDays   DEFAULT 7,          -- N chung: ngày tiêu hao mỗi lần giao (BR-36a, DM-26)
    BulkDeliveryKg         DECIMAL(18,0) NOT NULL CONSTRAINT DF_cfg_BulkDelivery   DEFAULT 30000,      -- lượng mặc định một lần giao hàng xá (BR-36a)
    -- Bản 3, Phụ lục A.11 (đặc tả 7.2b, 8.5): cờ bổ sung BR-49 → BR-51, BR-48; giá trị mặc định PROPOSED.
    UnusedStockDays        SMALLINT      NOT NULL CONSTRAINT DF_cfg_UnusedStock    DEFAULT 60,         -- BR-49
    ReorderCoverDays       DECIMAL(6,1)  NOT NULL CONSTRAINT DF_cfg_ReorderCover   DEFAULT 20,         -- BR-50
    UsageDeviationPct      DECIMAL(5,1)  NOT NULL CONSTRAINT DF_cfg_UsageDev       DEFAULT 30,         -- BR-51 (%)
    StaleDataDays          SMALLINT      NOT NULL CONSTRAINT DF_cfg_StaleData      DEFAULT 2,          -- BR-48
    TransitAlertDays       SMALLINT      NOT NULL CONSTRAINT DF_cfg_TransitAlert   DEFAULT 7,          -- BR-44 (plan TASK-TO T3): TO đi đường từ N ngày thì gắn cờ
    UpdatedBy              INT           NULL,
    UpdatedAt              DATETIME2(0)  NOT NULL CONSTRAINT DF_cfg_Updated        DEFAULT SYSUTCDATETIME(),
    TransferLeadDays       TINYINT       NOT NULL CONSTRAINT DF_cfg_TransferLead   DEFAULT 2, -- BR-64 (TASK-TR, migration 009): ngày vận chuyển điều chuyển; ngày cần mặc định = hôm nay + số này
    CONSTRAINT PK_cfg_System        PRIMARY KEY (ConfigID),
    CONSTRAINT CK_cfg_OneRow        CHECK (ConfigID = 1),
    CONSTRAINT FK_cfg_System_User   FOREIGN KEY (UpdatedBy) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_cfg_StdDays       CHECK (StandardMonthDays BETWEEN 20 AND 31),
    CONSTRAINT CK_cfg_Order         CHECK (CriticalDays > 0 AND CriticalDays < WarningDays
                                           AND WarningDays < OverstockDays AND OverstockDays <= OverstockDaysLowUsage),
    CONSTRAINT CK_cfg_LowUsage      CHECK (LowUsageKgPerMonth >= 0),
    CONSTRAINT CK_cfg_Window        CHECK (MinActiveDays >= 1 AND ActualWindowDays >= MinActiveDays),
    CONSTRAINT CK_cfg_PoLate        CHECK (PoLateMonths BETWEEN 1 AND 24),
    CONSTRAINT CK_cfg_PoAgeRef      CHECK (PoAgeReference IN (N'SNAPSHOT', N'TODAY')),
    CONSTRAINT CK_cfg_DeliveryDays  CHECK (DeliveryDays BETWEEN 1 AND 365),
    CONSTRAINT CK_cfg_BulkDelivery  CHECK (BulkDeliveryKg > 0),
    CONSTRAINT CK_cfg_UnusedStock   CHECK (UnusedStockDays >= 1),
    CONSTRAINT CK_cfg_ReorderCover  CHECK (ReorderCoverDays > 0),
    CONSTRAINT CK_cfg_UsageDev      CHECK (UsageDeviationPct > 0),
    CONSTRAINT CK_cfg_StaleData     CHECK (StaleDataDays >= 1),
    CONSTRAINT CK_cfg_TransitAlert  CHECK (TransitAlertDays BETWEEN 1 AND 365),
    CONSTRAINT CK_cfg_TransferLead  CHECK (TransferLeadDays BETWEEN 0 AND 30)
);

-- 3.2 Ngưỡng riêng cho từng cặp (nhà máy, nguyên liệu). CHỈ lưu phần người dùng ghi đè;
--     không có dòng nghĩa là dùng mặc định trong cfg_System.
--     DM-23 (TASK-031): SafetyDays = số ngày an toàn của cặp cho dự phóng tồn (BR-35); không thuộc thứ tự ngưỡng BR-12a.
--     DM-26 (TASK-035): DeliveryDays, DeliveryQtyKg = N riêng và định mức một chuyến của cặp (BR-36a); không thuộc thứ tự ngưỡng.
CREATE TABLE dbo.cfg_Stock_Threshold (
    ThresholdID    INT IDENTITY(1,1) NOT NULL,
    FactoryID      INT           NOT NULL,
    MaterialID     INT           NOT NULL,
    WarningDays    DECIMAL(6,1)  NULL,                   -- DOI dưới mức này => WARNING
    OverstockDays  DECIMAL(6,1)  NULL,                   -- DOI trên mức này => OVERSTOCK
    SafetyDays     DECIMAL(6,1)  NULL,                   -- số ngày an toàn (BR-35); NULL => CriticalDays của cfg_System
    DeliveryDays   DECIMAL(6,1)  NULL,                   -- N riêng của cặp (BR-36a); NULL => nguồn U kế tiếp
    DeliveryQtyKg  DECIMAL(18,0) NULL,                   -- định mức một chuyến của cặp (BR-36a); NULL => nguồn U kế tiếp
    Note         NVARCHAR(250) NULL,
    UpdatedBy      INT           NULL,
    UpdatedAt      DATETIME2(0)  NOT NULL CONSTRAINT DF_Threshold_Updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_cfg_Stock_Threshold PRIMARY KEY (ThresholdID),
    CONSTRAINT FK_Threshold_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_Threshold_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Threshold_User     FOREIGN KEY (UpdatedBy)  REFERENCES dbo.sys_User(UserID),
    CONSTRAINT UQ_Threshold_Pair     UNIQUE (FactoryID, MaterialID),
    CONSTRAINT CK_Threshold_Any      CHECK (WarningDays IS NOT NULL OR OverstockDays IS NOT NULL OR SafetyDays IS NOT NULL
                                           OR DeliveryDays IS NOT NULL OR DeliveryQtyKg IS NOT NULL),
    CONSTRAINT CK_Threshold_Pos      CHECK ((WarningDays IS NULL OR WarningDays > 0) AND (OverstockDays IS NULL OR OverstockDays > 0)),
    CONSTRAINT CK_Threshold_Order    CHECK (WarningDays IS NULL OR OverstockDays IS NULL OR WarningDays < OverstockDays),
    CONSTRAINT CK_Threshold_Safety   CHECK (SafetyDays IS NULL OR SafetyDays BETWEEN 0 AND 365),
    CONSTRAINT CK_Threshold_Delivery CHECK ((DeliveryDays IS NULL OR DeliveryDays BETWEEN 1 AND 365)
                                           AND (DeliveryQtyKg IS NULL OR DeliveryQtyKg > 0))
);

-- ============================================================================
-- NHÓM 4: DỮ LIỆU NẠP THEO NGÀY CHỐT (On Hand, Movement, PO Pending) VÀ DỰ BÁO
-- ============================================================================

-- 4.1 Tồn kho theo ngày chốt (file On Hand, sheet "SOH").
--     CHỈ lưu dòng SUB INV = RAW (DM-11); dòng TRANSIT chỉ dùng kiểm chéo, không lưu
--     (hàng đi đường lấy từ TO, BR-20). File bỏ mã tồn 0 => cặp có trong dim_Factory_Material
--     mà không có dòng thì SOH = 0 (BR-15c). SOH âm: bộ nạp báo lỗi dòng (Q-005).
CREATE TABLE dbo.fact_Inventory_SOH (
    SohID         BIGINT IDENTITY(1,1) NOT NULL,
    SnapshotDate  DATE          NOT NULL,
    FactoryID     INT           NOT NULL,
    MaterialID    INT           NOT NULL,
    SohQtyKg      DECIMAL(18,0) NOT NULL,
    BatchID       INT           NOT NULL,
    CONSTRAINT PK_fact_Inventory_SOH PRIMARY KEY (SohID),
    CONSTRAINT FK_SOH_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_SOH_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_SOH_Batch    FOREIGN KEY (BatchID)    REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT UQ_SOH_Key      UNIQUE (SnapshotDate, FactoryID, MaterialID),
    CONSTRAINT CK_SOH_Qty      CHECK (SohQtyKg >= 0)
);
CREATE NONCLUSTERED INDEX IX_SOH_FacMat ON dbo.fact_Inventory_SOH (FactoryID, MaterialID, SnapshotDate) INCLUDE (SohQtyKg);

-- 4.2 Dự báo nhu cầu một tháng (file Forecast "RM Usage", BR-15b, DM-16).
--     Mỗi file = một version; VersionDate = ngày lập; ForecastWeek = số tuần trong tên file (chỉ để hiển thị).
--     Tính toán dùng version mới nhất của tháng có VersionDate <= ngày chốt (BR-14).
CREATE TABLE dbo.fact_Demand_Forecast (
    ForecastID     BIGINT IDENTITY(1,1) NOT NULL,
    PeriodMonth    DATE          NOT NULL,
    VersionDate    DATE          NOT NULL,
    ForecastWeek   TINYINT       NULL,
    FactoryID      INT           NOT NULL,
    MaterialID     INT           NOT NULL,
    ForecastQtyKg  DECIMAL(18,0) NOT NULL,
    BatchID        INT           NOT NULL,
    CONSTRAINT PK_fact_Demand_Forecast PRIMARY KEY (ForecastID),
    CONSTRAINT FK_Forecast_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_Forecast_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Forecast_Batch    FOREIGN KEY (BatchID)    REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT UQ_Forecast_Key      UNIQUE (PeriodMonth, VersionDate, FactoryID, MaterialID),
    CONSTRAINT CK_Forecast_Qty      CHECK (ForecastQtyKg >= 0),
    CONSTRAINT CK_Forecast_Month    CHECK (DAY(PeriodMonth) = 1),
    CONSTRAINT CK_Forecast_Week     CHECK (ForecastWeek IS NULL OR ForecastWeek BETWEEN 1 AND 53)
);
-- Tra "phiên bản mới nhất không sau ngày chốt" của một cặp (nhà máy, nguyên liệu) trong một tháng
CREATE NONCLUSTERED INDEX IX_Forecast_FacMat ON dbo.fact_Demand_Forecast (FactoryID, MaterialID, PeriodMonth, VersionDate) INCLUDE (ForecastQtyKg);

-- 4.3 Nhập - xuất - tồn lũy kế từ ngày 1 của tháng (file Inventory Movement Report, sheet "INV46", DM-10).
--     Lưu NGUYÊN số MTD của file. Số phát sinh từng ngày = MTD tại C - MTD tại ngày chốt liền trước
--     cùng tháng, tính ở Domain (BR-15a), không lưu (BR-13).
--     Tiêu hao thực tế lấy từ WipIssueQtyKg (BR-06). AdjustQtyKg có thể âm.
CREATE TABLE dbo.fact_Inventory_Movement (
    MovementID        BIGINT IDENTITY(1,1) NOT NULL,
    SnapshotDate      DATE          NOT NULL,
    FactoryID         INT           NOT NULL,
    MaterialID        INT           NOT NULL,
    BeginQtyKg        DECIMAL(18,0) NOT NULL,            -- "Begin Onhand Qty"
    ReceiveQtyKg      DECIMAL(18,0) NOT NULL,            -- "Qty Receive"
    WipIssueQtyKg     DECIMAL(18,0) NOT NULL,            -- "Wip Issue Qty"
    TransferInQtyKg   DECIMAL(18,0) NOT NULL,            -- "Transfer In Qty"
    TransferOutQtyKg  DECIMAL(18,0) NOT NULL,            -- "Transfer Out Qty"
    AdjustQtyKg       DECIMAL(18,0) NOT NULL,            -- "Adjust Qty"
    ClosedQtyKg       DECIMAL(18,0) NOT NULL,            -- "Closed Onhand Qty"
    BatchID           INT           NOT NULL,
    CONSTRAINT PK_fact_Inventory_Movement PRIMARY KEY (MovementID),
    CONSTRAINT FK_Mov_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_Mov_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Mov_Batch    FOREIGN KEY (BatchID)    REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT UQ_Mov_Key      UNIQUE (SnapshotDate, FactoryID, MaterialID),
    CONSTRAINT CK_Mov_Qty      CHECK (BeginQtyKg >= 0 AND ReceiveQtyKg >= 0 AND WipIssueQtyKg >= 0
                                      AND TransferInQtyKg >= 0 AND TransferOutQtyKg >= 0 AND ClosedQtyKg >= 0)
);
CREATE NONCLUSTERED INDEX IX_Mov_FacMat ON dbo.fact_Inventory_Movement (FactoryID, MaterialID, SnapshotDate) INCLUDE (WipIssueQtyKg, ReceiveQtyKg);

-- 4.4 PO và PAG còn mở theo ngày chốt (file PO Pending, sheet "FINISH PENDING", DM-12).
--     DocType: PO hoặc PAG (hợp đồng khung, Line status Effective) - PAG tính vào hàng đang về như PO
--     nhưng hiển thị tách riêng (BR-19b). RemainingQtyKg lấy NGUYÊN cột "Deliver remainder" (BR-19).
--     Khóa có DeliveryDate: một (PO, NL) có thể có nhiều ngày giao (Q-013).
--     DeliveryDate thực chất là NGÀY TẠO PO (ERP để mặc định ngày giao = ngày tạo; chủ dự án chốt 12/10/2026, PLAN-003 D8):
--     chỉ dùng cho "PO trễ hạn nhận" (BR-19c) và thứ tự FIFO, không dùng để đoán ngày hàng về. Tên cột giữ nguyên.
--     PONote = ghép "Note(PO-HD)" và "PO Notes"; dùng để khớp mã đề nghị mua (BR-27).
--     POR và PO Pending phải nạp cùng ngày chốt (BR-17).
CREATE TABLE dbo.fact_PO_Pending (
    PoPendingID     BIGINT IDENTITY(1,1) NOT NULL,
    SnapshotDate    DATE           NOT NULL,
    FactoryID       INT            NOT NULL,
    SupplierID      INT            NOT NULL,
    DocType         NVARCHAR(3)    NOT NULL,             -- PO / PAG
    PONumber        NVARCHAR(30)   NOT NULL,             -- "Purchase order/PAG"
    MaterialID      INT            NOT NULL,
    OrderedQtyKg    DECIMAL(18,0)  NOT NULL,             -- "Quantity"
    ReceivedQtyKg   DECIMAL(18,0)  NOT NULL,             -- "Received/Release"
    RemainingQtyKg  DECIMAL(18,0)  NOT NULL,             -- "Deliver remainder"
    DeliveryDate    DATE           NULL,                 -- "Delivery date" của file = ngày tạo PO
    LineStatus      NVARCHAR(20)   NULL,                 -- "Line status": Open Order / Effective
    PONote          NVARCHAR(1000) NULL,
    BatchID         INT            NOT NULL,
    CONSTRAINT PK_fact_PO_Pending PRIMARY KEY (PoPendingID),
    CONSTRAINT FK_POP_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_POP_Supplier FOREIGN KEY (SupplierID) REFERENCES dbo.dim_Supplier(SupplierID),
    CONSTRAINT FK_POP_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_POP_Batch    FOREIGN KEY (BatchID)    REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT UQ_POP_Key      UNIQUE (SnapshotDate, PONumber, MaterialID, DeliveryDate),
    CONSTRAINT CK_POP_DocType  CHECK (DocType IN (N'PO', N'PAG')),
    CONSTRAINT CK_POP_Qty      CHECK (OrderedQtyKg >= 0 AND ReceivedQtyKg >= 0 AND RemainingQtyKg >= 0)
);
CREATE NONCLUSTERED INDEX IX_POP_FacMat ON dbo.fact_PO_Pending (FactoryID, MaterialID, SnapshotDate) INCLUDE (RemainingQtyKg, DeliveryDate, DocType);

-- ============================================================================
-- NHÓM 5: PHIẾU NHẬN (POR) VÀ ĐIỀU CHUYỂN (TO)
-- ============================================================================

-- 5.1 Phiếu nhận hàng từ nhà cung cấp (file "PO receipt DDMMYY-DDMMYY", sheet "POR", DM-13).
--     File không có số dòng PO => khóa (ReceiptNumber, MaterialID).
--     ReceivedQtyKg = cột "Quantity"; bộ nạp kiểm cột "Unit" = Kg (BR-18a).
--     InventoryDate = "Date Delivery": ngày tồn kho tăng, dùng để so với ngày chốt.
--     PAGNumber = cột "PAG" (0 hoặc rỗng => NULL).
--     Không có FK tới PO: PO hoàn tất sẽ không còn trong fact_PO_Pending.
--     Nạp thay các dòng có InventoryDate trong khoảng ngày của tên file (BR-18).
CREATE TABLE dbo.fact_PO_Receipt (
    ReceiptID      BIGINT IDENTITY(1,1) NOT NULL,
    ReceiptNumber  NVARCHAR(30)  NOT NULL,               -- "POR"
    PONumber       NVARCHAR(30)  NOT NULL,               -- "PO Number"
    PAGNumber      NVARCHAR(30)  NULL,                   -- "PAG"
    FactoryID      INT           NOT NULL,
    SupplierID     INT           NOT NULL,
    MaterialID     INT           NOT NULL,
    InventoryDate  DATE          NOT NULL,
    ReceivedQtyKg  DECIMAL(18,0) NOT NULL,
    BatchID        INT           NOT NULL,
    CONSTRAINT PK_fact_PO_Receipt PRIMARY KEY (ReceiptID),
    CONSTRAINT FK_POR_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_POR_Supplier FOREIGN KEY (SupplierID) REFERENCES dbo.dim_Supplier(SupplierID),
    CONSTRAINT FK_POR_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_POR_Batch    FOREIGN KEY (BatchID)    REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT UQ_POR_Key      UNIQUE (ReceiptNumber, MaterialID),
    CONSTRAINT CK_POR_Qty      CHECK (ReceivedQtyKg >= 0)
);
CREATE NONCLUSTERED INDEX IX_POR_FacMat ON dbo.fact_PO_Receipt (FactoryID, MaterialID, InventoryDate) INCLUDE (ReceivedQtyKg);

-- 5.2 Điều chuyển nội bộ giữa các nhà máy (TransferOrderInquiryTmp_*.xlsx).
--     Nạp theo kiểu CẬP NHẬT theo khóa (TransferNumber, MaterialID) (BR-19a).
--     Tồn kho nhà máy nhận tăng theo ReceivedQtyKg (BR-20a, BR-47); PostedQtyKg của kế toán, không dùng. Đang đi đường tại C: BR-20.
--     TO có một đầu ngoài các nhà máy của Master: bộ nạp từ chối dòng, báo lỗi (Q-003).
--     File không có số dòng -> giả định mỗi nguyên liệu xuất hiện một lần trong một TO.
CREATE TABLE dbo.fact_Internal_Transfer (
    TransferID      BIGINT IDENTITY(1,1) NOT NULL,
    TransferNumber  NVARCHAR(30)  NOT NULL,
    MaterialID      INT           NOT NULL,
    FromFactoryID   INT           NOT NULL,
    ToFactoryID     INT           NOT NULL,
    TransferStatus  NVARCHAR(10)  NOT NULL,
    ShippedDate     DATE          NULL,
    ReceivedDate    DATE          NULL,
    TransferQtyKg   DECIMAL(18,0) NOT NULL CONSTRAINT DF_TO_Transfer DEFAULT 0,
    ShippedQtyKg    DECIMAL(18,0) NOT NULL CONSTRAINT DF_TO_Shipped  DEFAULT 0,
    ReceivedQtyKg   DECIMAL(18,0) NOT NULL CONSTRAINT DF_TO_Received DEFAULT 0,
    PostedQtyKg     DECIMAL(18,0) NOT NULL CONSTRAINT DF_TO_Posted   DEFAULT 0,
    ScrappedQtyKg   DECIMAL(18,0) NOT NULL CONSTRAINT DF_TO_Scrapped DEFAULT 0,
    BatchID         INT           NOT NULL,
    CONSTRAINT PK_fact_Internal_Transfer PRIMARY KEY (TransferID),
    CONSTRAINT FK_TO_Material FOREIGN KEY (MaterialID)    REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_TO_From     FOREIGN KEY (FromFactoryID) REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_TO_To       FOREIGN KEY (ToFactoryID)   REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_TO_Batch    FOREIGN KEY (BatchID)       REFERENCES dbo.sys_Import_Batch(BatchID),
    CONSTRAINT UQ_TO_Key      UNIQUE (TransferNumber, MaterialID),
    CONSTRAINT CK_TO_Status   CHECK (TransferStatus IN (N'Created', N'Shipped', N'Received')),
    CONSTRAINT CK_TO_Factories CHECK (FromFactoryID <> ToFactoryID),
    CONSTRAINT CK_TO_Qty      CHECK (TransferQtyKg >= 0 AND ShippedQtyKg >= 0 AND ReceivedQtyKg >= 0 AND PostedQtyKg >= 0 AND ScrappedQtyKg >= 0),
    CONSTRAINT CK_TO_RecvDate CHECK (TransferStatus <> N'Received' OR ReceivedDate IS NOT NULL),
    CONSTRAINT CK_TO_DateOrder CHECK (ShippedDate IS NULL OR ReceivedDate IS NULL OR ReceivedDate >= ShippedDate)
);
CREATE NONCLUSTERED INDEX IX_TO_To   ON dbo.fact_Internal_Transfer (ToFactoryID, MaterialID, TransferStatus) INCLUDE (ShippedDate, ReceivedDate, ShippedQtyKg, PostedQtyKg);
CREATE NONCLUSTERED INDEX IX_TO_From ON dbo.fact_Internal_Transfer (FromFactoryID, MaterialID);

-- ============================================================================
-- NHÓM 6: DỮ LIỆU DO NGƯỜI DÙNG TẠO TRÊN WEB
-- ============================================================================

-- 6.1 Chặn tồn thủ công (hàng block / chờ kết quả kiểm nghiệm). Tách riêng khỏi snapshot SOH
--     để không mất khi nạp snapshot mới. Hiệu lực tại C: BR-04.
CREATE TABLE dbo.fact_Inventory_Block (
    BlockID       INT IDENTITY(1,1) NOT NULL,
    FactoryID     INT           NOT NULL,
    MaterialID    INT           NOT NULL,
    BlockedQtyKg  DECIMAL(18,0) NOT NULL,
    Reason        NVARCHAR(250) NULL,
    StartDate     DATE          NOT NULL,
    EndDate       DATE          NULL,
    CreatedBy     INT           NOT NULL,
    CreatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_Block_Created DEFAULT SYSUTCDATETIME(),
    ReleasedBy    INT           NULL,                    -- ai bỏ chặn
    ReleasedAt    DATETIME2(0)  NULL,                    -- thời điểm bỏ chặn
    CONSTRAINT PK_fact_Inventory_Block PRIMARY KEY (BlockID),
    CONSTRAINT FK_Block_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_Block_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Block_User     FOREIGN KEY (CreatedBy)  REFERENCES dbo.sys_User(UserID),
    CONSTRAINT FK_Block_Released FOREIGN KEY (ReleasedBy) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Block_Qty      CHECK (BlockedQtyKg > 0),
    CONSTRAINT CK_Block_Dates    CHECK (EndDate IS NULL OR EndDate >= StartDate),
    -- Bỏ chặn: ghi đủ cả người và thời điểm, và phải có EndDate (BR-28).
    -- Không có cột Status riêng (trạng thái suy ra từ EndDate).
    CONSTRAINT CK_Block_Release  CHECK ((ReleasedBy IS NULL AND ReleasedAt IS NULL)
                                        OR (ReleasedBy IS NOT NULL AND ReleasedAt IS NOT NULL AND EndDate IS NOT NULL))
);
CREATE NONCLUSTERED INDEX IX_Block_FacMat ON dbo.fact_Inventory_Block (FactoryID, MaterialID) INCLUDE (StartDate, EndDate, BlockedQtyKg);

-- 6.2 Kế hoạch giao hàng theo ngày (BR-26). Lưới tuần nhập tấn, lưu kg (BR-33).
--     Dòng chưa có PO (PONumber NULL): cho nhiều dòng cùng ngày (Q-004) => khóa duy nhất chỉ áp
--     cho dòng có PONumber, bằng chỉ mục có điều kiện UX_Plan_Key (DM-02).
CREATE TABLE dbo.fact_Delivery_Plan (
    PlanID        BIGINT IDENTITY(1,1) NOT NULL,
    PlanDate      DATE          NOT NULL,
    FactoryID     INT           NOT NULL,
    MaterialID    INT           NOT NULL,
    SupplierID    INT           NOT NULL,
    PONumber      NVARCHAR(30)  NULL,
    PlannedQtyKg  DECIMAL(18,0) NOT NULL,
    Note          NVARCHAR(250) NULL,
    CreatedBy     INT           NOT NULL,
    CreatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_Plan_Created DEFAULT SYSUTCDATETIME(),
    UpdatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_Plan_Updated DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_fact_Delivery_Plan PRIMARY KEY (PlanID),
    CONSTRAINT FK_Plan_Factory  FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_Plan_Material FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Plan_Supplier FOREIGN KEY (SupplierID) REFERENCES dbo.dim_Supplier(SupplierID),
    CONSTRAINT FK_Plan_User     FOREIGN KEY (CreatedBy)  REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Plan_Qty      CHECK (PlannedQtyKg > 0)
);
CREATE UNIQUE NONCLUSTERED INDEX UX_Plan_Key ON dbo.fact_Delivery_Plan (PlanDate, FactoryID, MaterialID, SupplierID, PONumber)
    WHERE PONumber IS NOT NULL;
CREATE NONCLUSTERED INDEX IX_Plan_FacMat ON dbo.fact_Delivery_Plan (FactoryID, MaterialID, PlanDate) INCLUDE (PlannedQtyKg);

-- 6.3 Đề nghị mua gửi Purchaser (file nháp xuất ra Excel)  [CÓ THỂ TẠO SAU]
--     RequestCode ghi vào ô ghi chú của dòng PO trên ERP để khớp lại khi nạp PO pending
--     (tìm trong fact_PO_Pending.PONote). Trạng thái MATCHED cần có số PO khớp (BR-27).
CREATE TABLE dbo.fact_Purchase_Request (
    RequestID         INT IDENTITY(1,1) NOT NULL,
    RequestCode       NVARCHAR(30)  NOT NULL,
    RequestDate       DATE          NOT NULL,
    FactoryID         INT           NOT NULL,
    MaterialID        INT           NOT NULL,
    SupplierID        INT           NULL,
    RequestedQtyKg    DECIMAL(18,0) NOT NULL,
    NeedByDate        DATE          NULL,
    RequestStatus     NVARCHAR(10)  NOT NULL CONSTRAINT DF_Req_Status DEFAULT N'SENT',
    MatchedPONumber   NVARCHAR(30)  NULL,
    CreatedBy         INT           NOT NULL,
    CreatedAt         DATETIME2(0)  NOT NULL CONSTRAINT DF_Req_Created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_fact_Purchase_Request PRIMARY KEY (RequestID),
    CONSTRAINT UQ_Req_Code      UNIQUE (RequestCode),
    CONSTRAINT FK_Req_Factory   FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_Req_Material  FOREIGN KEY (MaterialID) REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_Req_Supplier  FOREIGN KEY (SupplierID) REFERENCES dbo.dim_Supplier(SupplierID),
    CONSTRAINT FK_Req_User      FOREIGN KEY (CreatedBy)  REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Req_Qty       CHECK (RequestedQtyKg > 0),
    CONSTRAINT CK_Req_Status    CHECK (RequestStatus IN (N'SENT', N'MATCHED', N'EXPIRED', N'CANCELLED')),
    CONSTRAINT CK_Req_Matched   CHECK (RequestStatus <> N'MATCHED' OR MatchedPONumber IS NOT NULL),
    CONSTRAINT CK_Req_NeedBy    CHECK (NeedByDate IS NULL OR NeedByDate >= RequestDate)
);
-- Tra "đã đề nghị mua, đang chờ PO" của một cặp (nhà máy, nguyên liệu)
CREATE NONCLUSTERED INDEX IX_Req_FacMat ON dbo.fact_Purchase_Request (FactoryID, MaterialID, RequestStatus) INCLUDE (RequestedQtyKg, NeedByDate);

-- 6.4 Nhu cầu tháng sửa tay theo cặp (BR-05a, BR-05b, DM-24). CHỈ THÊM DÒNG: mỗi lần sửa hoặc bỏ là một dòng mới,
--     không sửa, không xóa. DemandQtyKg NULL = bỏ sửa tay từ EffectiveDate. Số áp dụng tại C chọn ở Domain (BR-05b).
CREATE TABLE dbo.fact_Demand_Override (
    OverrideID     BIGINT IDENTITY(1,1) NOT NULL,
    FactoryID      INT           NOT NULL,
    MaterialID     INT           NOT NULL,
    PeriodMonth    DATE          NOT NULL,
    EffectiveDate  DATE          NOT NULL,
    DemandQtyKg    DECIMAL(18,0) NULL,
    Reason         NVARCHAR(250) NOT NULL,
    CreatedBy      INT           NOT NULL,
    CreatedAt      DATETIME2(0)  NOT NULL CONSTRAINT DF_DemOv_Created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_fact_Demand_Override PRIMARY KEY (OverrideID),
    CONSTRAINT FK_DemOv_Pair      FOREIGN KEY (FactoryID, MaterialID) REFERENCES dbo.dim_Factory_Material(FactoryID, MaterialID),
    CONSTRAINT FK_DemOv_User      FOREIGN KEY (CreatedBy) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_DemOv_Month     CHECK (DAY(PeriodMonth) = 1),
    CONSTRAINT CK_DemOv_Effective CHECK (EffectiveDate >= PeriodMonth AND EffectiveDate < DATEADD(MONTH, 1, PeriodMonth)),
    CONSTRAINT CK_DemOv_Qty       CHECK (DemandQtyKg IS NULL OR DemandQtyKg >= 0),
    CONSTRAINT CK_DemOv_Reason    CHECK (LEN(LTRIM(RTRIM(Reason))) > 0)
);
-- Tra "dòng áp dụng tại C" của một cặp trong một tháng (BR-05b)
CREATE NONCLUSTERED INDEX IX_DemOv_Key ON dbo.fact_Demand_Override (FactoryID, MaterialID, PeriodMonth, EffectiveDate, OverrideID) INCLUDE (DemandQtyKg);

-- 6.5 Danh sách cần mua (F08b, đặc tả 5.9, Q-027, Q-028; thêm ở bản 3, migration 004). Cặp (NM, NL) thiếu nguồn do người lập kế hoạch ghi lại để xem lại.
--     Lượng thiếu tới hết C+28 + mức an toàn do server tính (domain), SP không tính (G3). Mỗi cặp một dòng WAITING; WAITING → CONVERTED
--     hoặc DROPPED là trạng thái cuối (dòng mới cho cặp ấy được phép sau đó). Người sửa cuối ghi ở sys_Audit_Log, không thêm cột.
CREATE TABLE dbo.fact_Purchase_Need (
    NeedID        INT IDENTITY(1,1) NOT NULL,
    FactoryID     INT           NOT NULL,
    MaterialID    INT           NOT NULL,
    SnapshotDate  DATE          NOT NULL,
    ShortageKg    DECIMAL(18,0) NOT NULL,
    NeedStatus    NVARCHAR(10)  NOT NULL CONSTRAINT DF_Need_Status DEFAULT N'WAITING',
    CreatedBy     INT           NOT NULL,
    CreatedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_Need_Created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_fact_Purchase_Need PRIMARY KEY (NeedID),
    CONSTRAINT FK_Need_Pair   FOREIGN KEY (FactoryID, MaterialID) REFERENCES dbo.dim_Factory_Material(FactoryID, MaterialID),
    CONSTRAINT FK_Need_User   FOREIGN KEY (CreatedBy) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_Need_Qty    CHECK (ShortageKg > 0),
    CONSTRAINT CK_Need_Status CHECK (NeedStatus IN (N'WAITING', N'CONVERTED', N'DROPPED'))
);
-- Mỗi cặp (NM, NL) chỉ một dòng WAITING (thêm lại = cập nhật lượng)
CREATE UNIQUE NONCLUSTERED INDEX UX_Need_Waiting ON dbo.fact_Purchase_Need (FactoryID, MaterialID)
    WHERE NeedStatus = N'WAITING';

-- 6.6 File chốt dự báo theo (tháng, nhà máy) (F03b, BR-55, BR-57, US-SUP-11; thêm ở bản 3, migration 007). CHỈ THÊM DÒNG:
--     mỗi lần chọn hoặc "về mặc định" (VersionDate NULL) là một dòng mới, không sửa, không xóa. Số dự báo áp dụng tại C chọn ở
--     Domain (position/domain/forecastSelection.ts): dòng có EffectiveDate <= C lớn nhất (bằng nhau: SelectionID lớn nhất).
--     Không có UNIQUE: cho phép nhiều dòng cùng (tháng, nhà máy, ngày hiệu lực), dòng sau thắng (cùng kiểu BR-05b).
--     Không FK tới fact_Demand_Forecast (không có khóa duy nhất theo (tháng, version)); usp_Forecast_SelectFinal kiểm version có dòng.
CREATE TABLE dbo.cfg_Forecast_Selection (
    SelectionID    INT IDENTITY(1,1) NOT NULL,
    PeriodMonth    DATE          NOT NULL,
    FactoryID      INT           NOT NULL,
    VersionDate    DATE          NULL,
    EffectiveDate  DATE          NOT NULL,
    Reason         NVARCHAR(200) NULL,
    SelectedBy     INT           NOT NULL,
    SelectedAt     DATETIME2(0)  NOT NULL CONSTRAINT DF_FcSel_At DEFAULT SYSUTCDATETIME(),
    CONSTRAINT PK_cfg_Forecast_Selection PRIMARY KEY (SelectionID),
    CONSTRAINT FK_FcSel_Factory   FOREIGN KEY (FactoryID)  REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_FcSel_User      FOREIGN KEY (SelectedBy) REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_FcSel_Month     CHECK (DAY(PeriodMonth) = 1),
    CONSTRAINT CK_FcSel_Effective CHECK (EffectiveDate >= PeriodMonth AND EffectiveDate < DATEADD(MONTH, 1, PeriodMonth))
);

-- 6.7 Đề nghị điều chuyển nguyên liệu giữa các nhà máy (F09, BR-60 → BR-66, US-SUP-13; thêm ở bản 3, migration 009). Khung soi: fact_Purchase_Request.
--     Chỉ là đề nghị của hệ thống, KHÔNG làm đổi tồn, vị thế hay dự phóng (chỉ TO thật ở fact_Internal_Transfer mới tính, BR-20, BR-66).
--     RequestCode = 'TR' + yyMMdd + '-' + số thứ tự trong ngày (BR-63). MATCHED phải có số TO (MatchedTransferNumber); một số TO chỉ gắn một
--     đề nghị MATCHED (UX_TrReq_MatchedTO, BR-65). Không FK tới fact_Internal_Transfer: khóa TO là (TransferNumber, MaterialID) và số TO có thể
--     chưa được nạp lúc xác nhận. SENT không tự hết hạn (BR-63). Lượng dư, lượng thiếu, đề xuất do domain tính, SP không tính (G3).
CREATE TABLE dbo.fact_Transfer_Request (
    TransferRequestID      INT IDENTITY(1,1) NOT NULL,
    RequestCode            NVARCHAR(30)  NOT NULL,
    RequestDate            DATE          NOT NULL,
    FromFactoryID          INT           NOT NULL,
    ToFactoryID            INT           NOT NULL,
    MaterialID             INT           NOT NULL,
    RequestedQtyKg         DECIMAL(18,0) NOT NULL,
    NeedByDate             DATE          NOT NULL,
    RequestStatus          NVARCHAR(10)  NOT NULL CONSTRAINT DF_TrReq_Status DEFAULT N'SENT',
    MatchedTransferNumber  NVARCHAR(30)  NULL,
    CreatedBy              INT           NOT NULL,
    CreatedAt              DATETIME2(0)  NOT NULL CONSTRAINT DF_TrReq_Created DEFAULT SYSUTCDATETIME(),
    PlannedShipDate        DATE          NULL,                -- ngày xuất dự kiến khi Đồng ý (BR-67, BR-69; migration 010)
    CONSTRAINT PK_fact_Transfer_Request PRIMARY KEY (TransferRequestID),
    CONSTRAINT UQ_TrReq_Code      UNIQUE (RequestCode),
    CONSTRAINT FK_TrReq_From      FOREIGN KEY (FromFactoryID) REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_TrReq_To        FOREIGN KEY (ToFactoryID)   REFERENCES dbo.dim_Factory(FactoryID),
    CONSTRAINT FK_TrReq_Material  FOREIGN KEY (MaterialID)    REFERENCES dbo.dim_Material(MaterialID),
    CONSTRAINT FK_TrReq_User      FOREIGN KEY (CreatedBy)     REFERENCES dbo.sys_User(UserID),
    CONSTRAINT CK_TrReq_Qty       CHECK (RequestedQtyKg > 0),
    CONSTRAINT CK_TrReq_Status    CHECK (RequestStatus IN (N'SENT', N'MATCHED', N'EXPIRED', N'CANCELLED')),
    CONSTRAINT CK_TrReq_Factories CHECK (FromFactoryID <> ToFactoryID),
    CONSTRAINT CK_TrReq_Matched   CHECK (RequestStatus <> N'MATCHED' OR MatchedTransferNumber IS NOT NULL),
    CONSTRAINT CK_TrReq_NeedBy    CHECK (NeedByDate >= RequestDate)
);
-- Tổng đề nghị SENT theo cặp, chiều đến (trừ vào gợi ý mua, BR-62) và chiều đi (trừ vào lượng dư, BR-60)
CREATE NONCLUSTERED INDEX IX_TrReq_To   ON dbo.fact_Transfer_Request (ToFactoryID, MaterialID, RequestStatus)   INCLUDE (RequestedQtyKg);
CREATE NONCLUSTERED INDEX IX_TrReq_From ON dbo.fact_Transfer_Request (FromFactoryID, MaterialID, RequestStatus) INCLUDE (RequestedQtyKg);
-- Một số TO chỉ gắn với một đề nghị MATCHED (BR-65)
CREATE UNIQUE NONCLUSTERED INDEX UX_TrReq_MatchedTO ON dbo.fact_Transfer_Request (MatchedTransferNumber)
    WHERE RequestStatus = N'MATCHED';

COMMIT TRANSACTION;
PRINT N'>>> Đã tạo xong schema PremixTrack_V3 (chưa có seed: chạy database/seed/).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    PRINT N'>>> LỖI, đã hoàn tác toàn bộ: ' + ERROR_MESSAGE();
    THROW;
END CATCH;
GO
