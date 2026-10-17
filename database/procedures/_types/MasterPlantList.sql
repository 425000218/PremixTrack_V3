-- ============================================================================
-- dbo.MasterPlantList — các dòng sheet "Plants" của Master Data (TVP cho usp_Import_MasterData, F03a).
-- Độ dài cột giống dim_Factory. Khóa chính, UNIQUE là lớp an toàn: domain validateMasterData đã báo trùng mã, trùng kho.
-- CREATE TYPE không có dạng CREATE OR ALTER: chỉ tạo khi chưa có, để chạy lại script được.
-- ============================================================================
IF TYPE_ID(N'dbo.MasterPlantList') IS NULL
    CREATE TYPE dbo.MasterPlantList AS TABLE (
        FactoryCode    NVARCHAR(10)  NOT NULL PRIMARY KEY,
        WarehouseCode  NVARCHAR(10)  NOT NULL UNIQUE,
        FactoryName    NVARCHAR(200) NULL,
        Region         NVARCHAR(10)  NOT NULL,
        PlantType      NVARCHAR(20)  NULL
    );
GO
