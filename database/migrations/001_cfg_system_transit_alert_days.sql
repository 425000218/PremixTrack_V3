-- ============================================================================
-- Migration 001 — thêm cfg_System.TransitAlertDays (BR-44, plan TASK-TO, ngưỡng "TO đi đường lâu" = 7 ngày).
-- Đã có trong baseline database/schema/PremixTrack_V3_Schema.sql; file này đưa DB ĐÃ TẠO trước đó lên cùng cấu trúc.
-- Chạy an toàn lại được: chỉ thêm khi cột chưa có. Chỉ chạy khi chủ dự án duyệt (CLAUDE.md, skill change-database).
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH(N'dbo.cfg_System', N'TransitAlertDays') IS NULL
    BEGIN
        ALTER TABLE dbo.cfg_System
            ADD TransitAlertDays SMALLINT NOT NULL
                CONSTRAINT DF_cfg_TransitAlert DEFAULT 7;
    END;

    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_cfg_TransitAlert')
    BEGIN
        -- Dùng SQL động: ALTER TABLE ... ADD CONSTRAINT phân giải tên cột lúc biên dịch lô, khi cột mới chưa có (Msg 207).
        EXEC (N'ALTER TABLE dbo.cfg_System
            ADD CONSTRAINT CK_cfg_TransitAlert CHECK (TransitAlertDays BETWEEN 1 AND 365);');
    END;

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 001: cfg_System.TransitAlertDays đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
