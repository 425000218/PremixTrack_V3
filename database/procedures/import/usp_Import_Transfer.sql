-- ============================================================================
-- usp_Import_Transfer — ghi TO theo kiểu CẬP NHẬT theo khóa (TransferNumber, MaterialID), giữ bản mới nhất (F03b, BR-19a).
-- Dòng đã có: chỉ ghi đè khi ngày chốt của lần nạp >= ngày chốt của lần nạp đã ghi dòng đó (qua BatchID); ngược lại giữ
-- nguyên (KeptNewer). Dòng chưa có: thêm. KHÔNG xóa TO không còn trong file. Nạp lần hai có dòng Shipped → Received
-- thì cập nhật, không thêm dòng (AC-03.10).
-- Trả số đếm thô: InsertedRows, UpdatedRows, KeptNewerRows.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_Transfer
    @BatchID INT,
    @Rows    dbo.ImportTransferList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @SnapshotDate DATE =
            (SELECT SnapshotDate FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID AND BatchType = N'TRANSFER');
        IF @SnapshotDate IS NULL
            THROW 50404, N'Không tìm thấy lần nạp Transfer Order', 1;

        BEGIN TRANSACTION;

        UPDATE t
           SET FromFactoryID = r.FromFactoryID, ToFactoryID = r.ToFactoryID, TransferStatus = r.TransferStatus,
               ShippedDate = r.ShippedDate, ReceivedDate = r.ReceivedDate,
               TransferQtyKg = r.TransferQtyKg, ShippedQtyKg = r.ShippedQtyKg, ReceivedQtyKg = r.ReceivedQtyKg,
               PostedQtyKg = r.PostedQtyKg, ScrappedQtyKg = r.ScrappedQtyKg, BatchID = @BatchID
          FROM dbo.fact_Internal_Transfer t
          JOIN @Rows r ON r.TransferNumber = t.TransferNumber AND r.MaterialID = t.MaterialID
          JOIN dbo.sys_Import_Batch b ON b.BatchID = t.BatchID
         WHERE b.SnapshotDate <= @SnapshotDate;
        DECLARE @Updated INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_Internal_Transfer
            (TransferNumber, MaterialID, FromFactoryID, ToFactoryID, TransferStatus, ShippedDate, ReceivedDate,
             TransferQtyKg, ShippedQtyKg, ReceivedQtyKg, PostedQtyKg, ScrappedQtyKg, BatchID)
        SELECT r.TransferNumber, r.MaterialID, r.FromFactoryID, r.ToFactoryID, r.TransferStatus, r.ShippedDate, r.ReceivedDate,
               r.TransferQtyKg, r.ShippedQtyKg, r.ReceivedQtyKg, r.PostedQtyKg, r.ScrappedQtyKg, @BatchID
          FROM @Rows r
         WHERE NOT EXISTS (SELECT 1 FROM dbo.fact_Internal_Transfer t
                            WHERE t.TransferNumber = r.TransferNumber AND t.MaterialID = r.MaterialID);
        DECLARE @Inserted INT = @@ROWCOUNT;

        DECLARE @InFile INT = (SELECT COUNT(*) FROM @Rows);

        COMMIT TRANSACTION;

        SELECT @Inserted AS InsertedRows, @Updated AS UpdatedRows, @InFile - @Inserted - @Updated AS KeptNewerRows;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
