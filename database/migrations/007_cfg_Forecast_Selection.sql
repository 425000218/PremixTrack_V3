-- ============================================================================
-- Migration 007 — bảng dbo.cfg_Forecast_Selection (file chốt dự báo theo (tháng, nhà máy); BR-55, BR-57; US-SUP-11;
-- kế hoạch docs/plans/TASK-du-bao-chot-plan.md mục 4.1) cho DB ĐÃ TẠO.
-- Chỉ THÊM bảng mới; không đụng bảng, cột, ràng buộc nào có sẵn. Chạy lại được (IF OBJECT_ID).
-- Giống đoạn "6.6" của database/schema/PremixTrack_V3_Schema.sql (DB mới dựng từ schema đã có bảng này).
-- Trước khi chạy: SAO LƯU DB (BACKUP DATABASE PremixTrack_V3 ...) — xem docs/operations/local-development.md.
-- Hoàn tác (bảng chỉ chứa lựa chọn, không chứa dự báo): DROP TABLE dbo.cfg_Forecast_Selection.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001.
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.cfg_Forecast_Selection', N'U') IS NULL
    BEGIN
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
    END;

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 007: bảng cfg_Forecast_Selection đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
