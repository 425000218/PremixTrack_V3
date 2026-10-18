-- ============================================================================
-- usp_Import_FindByChecksum — lần nạp gần nhất cùng loại file và cùng SHA-256 (chỉ đọc, F03a, plan TASK-B04 F10).
-- Bản xem trước dùng để báo "file này đã nạp lúc …"; vẫn cho ghi lại. Không có dòng → tập kết quả rỗng.
-- ImportedAt là giờ UTC (đặc tả 8.1), giao diện đổi sang giờ địa phương khi hiển thị.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_FindByChecksum
    @BatchType    NVARCHAR(12),
    @FileChecksum NVARCHAR(64)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT TOP (1) b.BatchID AS batchId, b.ImportedAt AS importedAt
        FROM dbo.sys_Import_Batch b
        WHERE b.BatchType = @BatchType AND b.FileChecksum = @FileChecksum
        ORDER BY b.BatchID DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
