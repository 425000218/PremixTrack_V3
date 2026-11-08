-- ============================================================================
-- usp_Import_Forecast — ghi một version Forecast (RM Usage; F03b, BR-14, BR-15b, đặc tả 8.3).
-- Một file = một version (PeriodMonth, VersionDate) CỦA CÁC NHÀ MÁY CÓ TRONG FILE (BR-56): xóa dòng của version thuộc các nhà máy có trong
-- @Rows rồi chèn bản mới, nên nạp lại cùng version là THAY (AC-SUP-03.1) còn file chỉ có một nhà máy KHÔNG xóa nhà máy khác
-- (AC-SUP-03.3). PeriodMonth và VersionDate lấy từ lần nạp (@BatchID); @Week chỉ để hiển thị.
-- Trả số đếm thô: ReplacedRows, InsertedRows, FactoryCount (số nhà máy có dòng trong file).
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

        DELETE f FROM dbo.fact_Demand_Forecast f
        WHERE f.PeriodMonth = @PeriodMonth AND f.VersionDate = @VersionDate
          AND f.FactoryID IN (SELECT r.FactoryID FROM @Rows r);
        DECLARE @Replaced INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_Demand_Forecast (PeriodMonth, VersionDate, ForecastWeek, FactoryID, MaterialID, ForecastQtyKg, BatchID)
        SELECT @PeriodMonth, @VersionDate, @Week, r.FactoryID, r.MaterialID, r.ForecastQtyKg, @BatchID
          FROM @Rows r;
        DECLARE @Inserted INT = @@ROWCOUNT;

        COMMIT TRANSACTION;

        SELECT @Replaced AS ReplacedRows, @Inserted AS InsertedRows, (SELECT COUNT(DISTINCT r.FactoryID) FROM @Rows r) AS FactoryCount;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
