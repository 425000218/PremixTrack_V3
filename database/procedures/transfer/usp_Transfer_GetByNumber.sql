-- ============================================================================
-- usp_Transfer_GetByNumber — chi tiết một TO: các dòng (nguyên liệu) của số TO, chỉ đọc (plan TASK-TO, US-TO-03).
-- Trả HAI tập kết quả: (1) SnapshotDate (ngày chốt mới nhất), TransitAlertDays; (2) các dòng của TO.
-- Không có dòng nào → tập (2) rỗng; lớp Service trả 404. Kiểm phạm vi nhà máy (BR-45) ở lớp Service, trên các dòng trả về.
-- SP không tính trạng thái, tuổi, cờ (G3). Không trả cột hao hụt: chưa có quy tắc hiển thị (plan T4).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Transfer_GetByNumber
    @TransferNumber NVARCHAR(30)
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @SnapshotDate DATE = (
            SELECT MAX(b.SnapshotDate) FROM dbo.sys_Import_Batch b
            WHERE b.BatchType IN (N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'));
        DECLARE @TransitAlertDays SMALLINT = (SELECT c.TransitAlertDays FROM dbo.cfg_System c WHERE c.ConfigID = 1);

        SELECT @SnapshotDate AS SnapshotDate, @TransitAlertDays AS TransitAlertDays;

        SELECT t.TransferID, t.TransferNumber, t.MaterialID, m.MaterialCode, m.MaterialName, m.Category, m.MaterialGroup,
               t.FromFactoryID, ff.FactoryCode AS FromFactoryCode,
               t.ToFactoryID, ft.FactoryCode AS ToFactoryCode,
               t.TransferStatus, t.ShippedDate, t.ReceivedDate,
               t.TransferQtyKg, t.ShippedQtyKg, t.ReceivedQtyKg, t.PostedQtyKg,
               t.BatchID, b.SnapshotDate AS BatchSnapshotDate, b.ImportedAt AS BatchImportedAt
        FROM dbo.fact_Internal_Transfer t
        JOIN dbo.dim_Material m ON m.MaterialID = t.MaterialID
        JOIN dbo.dim_Factory ff ON ff.FactoryID = t.FromFactoryID
        JOIN dbo.dim_Factory ft ON ft.FactoryID = t.ToFactoryID
        JOIN dbo.sys_Import_Batch b ON b.BatchID = t.BatchID
        WHERE t.TransferNumber = @TransferNumber
        ORDER BY m.MaterialCode ASC, t.TransferID ASC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
