-- ============================================================================
-- usp_Import_GetLatest — lần nạp mới nhất của từng loại file (F03b, BR-38; Bảng điều khiển F05 dùng lại), chỉ đọc.
-- Mỗi loại ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER, FORECAST có đã nạp thì một dòng: BatchType, LatestSnapshotDate
-- (ngày chốt lớn nhất; FORECAST: ngày lập version mới nhất), LastImportedAt (UTC). Loại chưa nạp lần nào: không có dòng.
-- Nạp bù (BR-38) so ngày chốt của file với LatestSnapshotDate: domain `isBackfill`, không so trong SQL (G3).
-- "Ngày mới nhất" lấy theo lần nạp (sys_Import_Batch), cùng cách usp_DataFreshness_Get; lần nạp bị hoàn tác không có dòng.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_GetLatest
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT b.BatchType, MAX(b.SnapshotDate) AS LatestSnapshotDate, MAX(b.ImportedAt) AS LastImportedAt
        FROM dbo.sys_Import_Batch b
        WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER', N'FORECAST')
        GROUP BY b.BatchType;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
