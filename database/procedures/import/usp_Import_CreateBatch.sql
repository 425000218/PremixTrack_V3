-- ============================================================================
-- usp_Import_CreateBatch — tạo MỘT lần nạp (sys_Import_Batch) cho file giao dịch hoặc Forecast (F03b, đặc tả E.2).
-- Bộ 5 file: Service gọi SP này 5 lần trong CÙNG transaction rồi gọi từng usp_Import_<Loại> với BatchID trả về.
-- Ràng buộc dữ liệu (CK_Batch_*) do bảng giữ: cutoff = snapshot + 1 ngày, tháng Forecast là ngày 1, hợp lệ + lỗi <= tổng.
-- Master dùng usp_Import_MasterData (tự tạo lần nạp của nó). Trả MỘT dòng: BatchID.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_CreateBatch
    @BatchType    NVARCHAR(12),
    @SnapshotDate DATE,
    @CutoffDate   DATE           = NULL,
    @PeriodMonth  DATE           = NULL,
    @FileName     NVARCHAR(255),
    @FileChecksum NVARCHAR(64)   = NULL,
    @TotalRows    INT,
    @ValidRows    INT,
    @ErrorRows    INT            = 0,
    @ImportedBy   INT,
    @Notes        NVARCHAR(500)  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @BatchType IS NULL OR @BatchType NOT IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER', N'FORECAST')
            THROW 50400, N'Loại lần nạp phải là ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER hoặc FORECAST', 1;
        IF @SnapshotDate IS NULL OR @FileName IS NULL OR @TotalRows IS NULL OR @ValidRows IS NULL OR @ImportedBy IS NULL
            THROW 50400, N'Thiếu thông tin lần nạp (ngày chốt, tên file, số dòng, người nạp)', 1;
        IF @BatchType = N'FORECAST' AND @PeriodMonth IS NULL
            THROW 50400, N'Lần nạp Forecast phải có tháng nhu cầu', 1;

        INSERT INTO dbo.sys_Import_Batch
            (BatchType, SnapshotDate, CutoffDate, PeriodMonth, FileName, FileChecksum, TotalRows, ValidRows, ErrorRows, ImportedBy, Notes)
        VALUES
            (@BatchType, @SnapshotDate, @CutoffDate, @PeriodMonth, @FileName, @FileChecksum, @TotalRows, @ValidRows, ISNULL(@ErrorRows, 0), @ImportedBy, @Notes);

        SELECT CAST(SCOPE_IDENTITY() AS INT) AS BatchID;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
