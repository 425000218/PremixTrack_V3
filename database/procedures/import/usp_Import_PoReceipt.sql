-- ============================================================================
-- usp_Import_PoReceipt — ghi phiếu nhận (POR) theo khoảng ngày của tên file (F03b, BR-18, BR-18a, đặc tả 8.3).
-- Xóa các phiếu có InventoryDate trong [@FromDate, @ToDate] rồi chèn bản mới; GIỮ NGUYÊN các ngày khác.
-- NCC phải có sẵn trong danh mục (file POR không có cột Group để tạo mới, BR-21): thiếu → 50400.
-- Trả số đếm thô: ReplacedRows, InsertedRows.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_PoReceipt
    @BatchID  INT,
    @FromDate DATE,
    @ToDate   DATE,
    @Rows     dbo.ImportPoReceiptList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @FromDate IS NULL OR @ToDate IS NULL OR @FromDate > @ToDate
            THROW 50400, N'Khoảng ngày của file PO receipt không hợp lệ', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID AND BatchType = N'POR')
            THROW 50404, N'Không tìm thấy lần nạp PO receipt', 1;
        IF EXISTS (SELECT 1 FROM @Rows r WHERE r.InventoryDate < @FromDate OR r.InventoryDate > @ToDate)
            THROW 50400, N'PO receipt có dòng ngoài khoảng ngày của file', 1;
        IF EXISTS (SELECT 1 FROM @Rows r WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Supplier s WHERE s.SupplierCode = r.SupplierCode))
            THROW 50400, N'PO receipt có mã nhà cung cấp không có trong danh mục', 1;

        BEGIN TRANSACTION;

        DELETE FROM dbo.fact_PO_Receipt WHERE InventoryDate BETWEEN @FromDate AND @ToDate;
        DECLARE @Replaced INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_PO_Receipt
            (ReceiptNumber, PONumber, PAGNumber, FactoryID, SupplierID, MaterialID, InventoryDate, ReceivedQtyKg, BatchID)
        SELECT r.ReceiptNumber, r.PONumber, r.PAGNumber, r.FactoryID, s.SupplierID, r.MaterialID, r.InventoryDate,
               r.ReceivedQtyKg, @BatchID
          FROM @Rows r
          JOIN dbo.dim_Supplier s ON s.SupplierCode = r.SupplierCode;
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
