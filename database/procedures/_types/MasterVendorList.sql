-- ============================================================================
-- dbo.MasterVendorList — các dòng sheet "Vendors" của Master Data (TVP cho usp_Import_MasterData, F03a).
-- SupplierType (LOCAL / IMPORT) do domain supplierTypeFromGroup suy từ Group, SP chỉ ghi.
-- ============================================================================
IF TYPE_ID(N'dbo.MasterVendorList') IS NULL
    CREATE TYPE dbo.MasterVendorList AS TABLE (
        SupplierCode   NVARCHAR(20)  NOT NULL PRIMARY KEY,
        SupplierName   NVARCHAR(250) NOT NULL,
        VendorGroup    NVARCHAR(20)  NOT NULL,
        Country        NVARCHAR(50)  NULL,
        SupplierType   NVARCHAR(10)  NOT NULL
    );
GO
