-- ============================================================================
-- usp_Import_Forecast — ghi một version Forecast (RM Usage; F03b, BR-14, BR-15b, đặc tả 8.3).
-- Một file = một version (PeriodMonth, VersionDate): xóa mọi dòng của version rồi chèn bản mới, nên nạp lại cùng version
-- là THAY (AC-SUP-03.1). PeriodMonth và VersionDate lấy từ lần nạp (@BatchID); @Week chỉ để hiển thị.
-- Trả số đếm thô: ReplacedRows, InsertedRows.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_Forecast
    @BatchID INT,
    @Week    TINYINT = NULL,
    @Rows    dbo.ImportForecastList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @PeriodMonth DATE, @VersionDate DATE;
        SELECT @PeriodMonth = PeriodMonth, @VersionDate = SnapshotDate
          FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID AND BatchType = N'FORECAST';
        IF @VersionDate IS NULL OR @PeriodMonth IS NULL
            THROW 50404, N'Không tìm thấy lần nạp Forecast', 1;

        BEGIN TRANSACTION;

        DELETE FROM dbo.fact_Demand_Forecast WHERE PeriodMonth = @PeriodMonth AND VersionDate = @VersionDate;
        DECLARE @Replaced INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, ForecastWeek, FactoryID, MaterialID, ForecastQtyKg, BatchID)
        SELECT @PeriodMonth, @VersionDate, @Week, r.FactoryID, r.MaterialID, r.ForecastQtyKg, @BatchID
          FROM @Rows r;
        DECLARE @Inserted INT = @@ROWCOUNT;

        COMMIT TRANSACTION;

        SELECT @Replaced AS ReplacedRows, @Inserted AS InsertedRows;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
