-- ============================================================================
-- usp_Import_Movement — ghi số MTD của Inventory Movement Report cho một ngày chốt (F03b, BR-15, BR-15a, đặc tả 8.3).
-- Lưu NGUYÊN số lũy kế từ ngày 1 của tháng; phát sinh từng ngày tính ở domain (BR-13), không lưu.
-- Xóa mọi dòng của ngày chốt của lần nạp rồi chèn bản mới. Trả số đếm thô: ReplacedRows, InsertedRows.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_Movement
    @BatchID INT,
    @Rows    dbo.ImportMovementList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @SnapshotDate DATE =
            (SELECT SnapshotDate FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID AND BatchType = N'MOVEMENT');
        IF @SnapshotDate IS NULL
            THROW 50404, N'Không tìm thấy lần nạp Inventory Movement', 1;

        BEGIN TRANSACTION;

        DELETE FROM dbo.fact_Inventory_Movement WHERE SnapshotDate = @SnapshotDate;
        DECLARE @Replaced INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_Inventory_Movement
            (SnapshotDate, FactoryID, MaterialID, BeginQtyKg, ReceiveQtyKg, WipIssueQtyKg, TransferInQtyKg, TransferOutQtyKg,
             AdjustQtyKg, ClosedQtyKg, BatchID)
        SELECT @SnapshotDate, r.FactoryID, r.MaterialID, r.BeginQtyKg, r.ReceiveQtyKg, r.WipIssueQtyKg, r.TransferInQtyKg,
               r.TransferOutQtyKg, r.AdjustQtyKg, r.ClosedQtyKg, @BatchID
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
