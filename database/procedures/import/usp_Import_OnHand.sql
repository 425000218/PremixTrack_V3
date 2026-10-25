-- ============================================================================
-- usp_Import_OnHand — ghi SOH (dòng SUB INV = RAW) của một ngày chốt (F03b, BR-15, BR-15c, đặc tả 8.3).
-- Xóa mọi SOH của ngày chốt của lần nạp rồi chèn bản mới: nạp lại cùng ngày không nhân đôi (AC-SUP-04.4).
-- Ngày chốt lấy từ chính lần nạp (@BatchID, do usp_Import_CreateBatch tạo). Dòng TRANSIT không vào đây (chỉ kiểm chéo).
-- Chạy trong transaction của bộ 5 file; gọi lẻ vẫn đúng vì tự mở transaction. Trả số đếm thô: ReplacedRows, InsertedRows.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_OnHand
    @BatchID INT,
    @Rows    dbo.ImportSohList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @SnapshotDate DATE =
            (SELECT SnapshotDate FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID AND BatchType = N'ONHAND');
        IF @SnapshotDate IS NULL
            THROW 50404, N'Không tìm thấy lần nạp On Hand', 1;

        BEGIN TRANSACTION;

        DELETE FROM dbo.fact_Inventory_SOH WHERE SnapshotDate = @SnapshotDate;
        DECLARE @Replaced INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_Inventory_SOH (SnapshotDate, FactoryID, MaterialID, SohQtyKg, BatchID)
        SELECT @SnapshotDate, r.FactoryID, r.MaterialID, r.SohQtyKg, @BatchID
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
