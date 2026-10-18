-- ============================================================================
-- dbo.MasterPlantItemList — các dòng sheet "Plant Items" (cặp mã kho – mã NL) của Master Data (TVP, F03a).
-- ============================================================================
IF TYPE_ID(N'dbo.MasterPlantItemList') IS NULL
    CREATE TYPE dbo.MasterPlantItemList AS TABLE (
        WarehouseCode  NVARCHAR(10) NOT NULL,
        MaterialCode   NVARCHAR(20) NOT NULL,
        PRIMARY KEY (WarehouseCode, MaterialCode)
    );
GO
