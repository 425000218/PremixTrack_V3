-- ============================================================================
-- dbo.MasterItemList — các dòng sheet "Items" của Master Data (TVP cho usp_Import_MasterData, F03a).
-- Độ dài cột giống dim_Material. BagKg đã làm tròn kg nguyên ở lớp Service (BR-01a); NULL = hàng xá.
-- ============================================================================
IF TYPE_ID(N'dbo.MasterItemList') IS NULL
    CREATE TYPE dbo.MasterItemList AS TABLE (
        MaterialCode   NVARCHAR(20)  NOT NULL PRIMARY KEY,
        MaterialName   NVARCHAR(250) NOT NULL,
        Category       NVARCHAR(50)  NOT NULL,
        MaterialGroup  NVARCHAR(20)  NOT NULL,
        PackingSpec    NVARCHAR(50)  NULL,
        BagKg          DECIMAL(9,0)  NULL,
        ItemType       NVARCHAR(10)  NULL
    );
GO
