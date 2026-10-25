-- ============================================================================
-- dbo.ImportNewSupplierList — NCC có trong file PO Pending mà chưa có trong danh mục: được tự tạo (BR-21, TVP, F03b).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportNewSupplierList') IS NULL
    CREATE TYPE dbo.ImportNewSupplierList AS TABLE (
        SupplierCode  NVARCHAR(20)  NOT NULL PRIMARY KEY,
        SupplierName  NVARCHAR(250) NOT NULL,
        VendorGroup   NVARCHAR(20)  NOT NULL,
        SupplierType  NVARCHAR(10)  NOT NULL
    );
GO
