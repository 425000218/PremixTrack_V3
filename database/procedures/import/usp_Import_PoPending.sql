-- ============================================================================
-- usp_Import_PoPending — ghi PO và PAG còn mở của một ngày chốt (F03b, BR-15, BR-19, BR-19b, BR-21, đặc tả 8.3).
-- Trong một transaction: (1) thêm NCC mới từ file (không sửa NCC đã có, BR-31), (2) xóa PO Pending của ngày chốt của
-- lần nạp, (3) chèn bản mới. RemainingQtyKg lấy nguyên cột "Deliver remainder" (BR-19), không tự tính.
-- Mã NCC của dòng phải có trong dim_Supplier sau bước (1), nếu không → 50400 (lớp Service phải truyền đủ NCC mới).
-- Trả số đếm thô: ReplacedRows, InsertedRows, NewSuppliers.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_PoPending
    @BatchID      INT,
    @Rows         dbo.ImportPoPendingList   READONLY,
    @NewSuppliers dbo.ImportNewSupplierList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @SnapshotDate DATE =
            (SELECT SnapshotDate FROM dbo.sys_Import_Batch WHERE BatchID = @BatchID AND BatchType = N'PO_PENDING');
        IF @SnapshotDate IS NULL
            THROW 50404, N'Không tìm thấy lần nạp PO Pending', 1;

        BEGIN TRANSACTION;

        INSERT INTO dbo.dim_Supplier (SupplierCode, SupplierName, VendorGroup, SupplierType)
        SELECT n.SupplierCode, n.SupplierName, n.VendorGroup, n.SupplierType
          FROM @NewSuppliers n
         WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Supplier s WHERE s.SupplierCode = n.SupplierCode);
        DECLARE @NewCount INT = @@ROWCOUNT;

        IF EXISTS (SELECT 1 FROM @Rows r WHERE NOT EXISTS (SELECT 1 FROM dbo.dim_Supplier s WHERE s.SupplierCode = r.SupplierCode))
            THROW 50400, N'PO Pending có mã nhà cung cấp không có trong danh mục và không được tạo mới', 1;

        DELETE FROM dbo.fact_PO_Pending WHERE SnapshotDate = @SnapshotDate;
        DECLARE @Replaced INT = @@ROWCOUNT;

        INSERT INTO dbo.fact_PO_Pending
            (SnapshotDate, FactoryID, SupplierID, DocType, PONumber, MaterialID, OrderedQtyKg, ReceivedQtyKg, RemainingQtyKg,
             DeliveryDate, LineStatus, PONote, BatchID)
        SELECT @SnapshotDate, r.FactoryID, s.SupplierID, r.DocType, r.PONumber, r.MaterialID, r.OrderedQtyKg, r.ReceivedQtyKg,
               r.RemainingQtyKg, r.DeliveryDate, r.LineStatus, r.PONote, @BatchID
          FROM @Rows r
          JOIN dbo.dim_Supplier s ON s.SupplierCode = r.SupplierCode;
        DECLARE @Inserted INT = @@ROWCOUNT;

        COMMIT TRANSACTION;

        SELECT @Replaced AS ReplacedRows, @Inserted AS InsertedRows, @NewCount AS NewSuppliers;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO
