-- ============================================================================
-- usp_DataFreshness_Get — dữ liệu thô để báo "dữ liệu cũ" (BR-48), chỉ đọc.
-- Trả MỘT dòng: LatestSnapshotDate (ngày chốt mới nhất đã nạp) và StaleDataDays (cfg_System).
-- Ngày chốt mới nhất = ngày lớn nhất của lần nạp bộ 5 file (ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER); nạp Master
-- và Forecast không tính (cùng cách lấy ở usp_Transfer_List, BR-38). Chưa có lần nạp nào → LatestSnapshotDate = NULL.
-- SP KHÔNG tính số ngày chênh, không so với "hôm nay" (G3, G9): Service lấy hôm nay theo APP_TIMEZONE, domain so sánh.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DataFreshness_Get
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT
            (SELECT MAX(b.SnapshotDate)
             FROM dbo.sys_Import_Batch b
             WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER')) AS LatestSnapshotDate,
            (SELECT c.StaleDataDays FROM dbo.cfg_System c WHERE c.ConfigID = 1)                  AS StaleDataDays;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH;
END;
GO
