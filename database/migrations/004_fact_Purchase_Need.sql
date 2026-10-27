-- ============================================================================
-- Migration 004 — bảng dbo.fact_Purchase_Need (F08b Danh sách cần mua; đặc tả 5.9, 8.2; Q-027, Q-028; US-SUP-10) cho DB ĐÃ TẠO.
-- Chỉ THÊM bảng mới và một chỉ mục duy nhất có lọc; không đụng bảng, cột, ràng buộc nào có sẵn. Chạy lại được (IF OBJECT_ID).
-- Giống đoạn "6.5" của database/schema/PremixTrack_V3_Schema.sql (DB mới dựng từ schema đã có bảng này).
-- Trước khi chạy: SAO LƯU DB (BACKUP DATABASE PremixTrack_V3 ...) — xem docs/operations/local-development.md.
-- Hoàn tác (chỉ khi bảng còn rỗng): DROP TABLE dbo.fact_Purchase_Need.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001.
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.fact_Purchase_Need', N'U') IS NULL
    BEGIN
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
    END;

    -- Mỗi cặp (NM, NL) chỉ một dòng WAITING (thêm lại = cập nhật lượng).
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Need_Waiting' AND object_id = OBJECT_ID(N'dbo.fact_Purchase_Need'))
        EXEC (N'CREATE UNIQUE NONCLUSTERED INDEX UX_Need_Waiting ON dbo.fact_Purchase_Need (FactoryID, MaterialID) WHERE NeedStatus = N''WAITING''');

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 004: bảng fact_Purchase_Need đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
