-- ============================================================================
-- SEED 01 — một dòng tham số chung cfg_System (ConfigID = 1), mọi cột lấy DEFAULT của schema.
-- Nguồn: PremixTrack-FE database/lean/PremixTrack_Lean_Schema.sql (phần "DỮ LIỆU KHỞI TẠO"), tách khỏi schema ở bản 3.
--   28 ngày chuẩn; CRITICAL < 7; WARNING < 15; OVERSTOCK > 75 (90 nếu dùng dưới 1 tấn/tháng); BR-49 → BR-51, BR-48 mặc định PROPOSED.
-- Chạy lại được: chỉ chèn khi chưa có dòng. Chạy bằng sqlcmd -f 65001 (database/scripts/run-sql.ps1).
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM dbo.cfg_System WITH (UPDLOCK, HOLDLOCK) WHERE ConfigID = 1)
        INSERT INTO dbo.cfg_System (ConfigID) VALUES (1);
    COMMIT TRANSACTION;
    PRINT N'>>> Seed 01: cfg_System đã có dòng ConfigID = 1.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
