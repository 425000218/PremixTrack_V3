-- ============================================================================
-- usp_Import_GetPreviousMovement — số Movement của ngày chốt liền trước @SnapshotDate, cho kiểm chéo POR_EQ_RECEIVE
-- (F03b, BR-15a, BR-15d), chỉ đọc. Chạy TRONG transaction của bộ 5 file. Trả HAI tập kết quả:
--   (1) PreviousDate: ngày chốt Movement lớn nhất < @SnapshotDate (NULL nếu chưa có)
--   (2) các dòng Movement của ngày đó: FactoryID, MaterialID, BeginQtyKg, … ClosedQtyKg (rỗng nếu chưa có)
-- Có cùng tháng với @SnapshotDate hay không, khoảng ngày nhận: domain `receiveWindow`, không tính trong SQL (G3).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_GetPreviousMovement
    @SnapshotDate DATE
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Previous DATE =
            (SELECT MAX(m.SnapshotDate) FROM dbo.fact_Inventory_Movement m WHERE m.SnapshotDate < @SnapshotDate);

        SELECT @Previous AS PreviousDate;

        SELECT m.FactoryID, m.MaterialID, m.BeginQtyKg, m.ReceiveQtyKg, m.WipIssueQtyKg, m.TransferInQtyKg,
               m.TransferOutQtyKg, m.AdjustQtyKg, m.ClosedQtyKg
        FROM dbo.fact_Inventory_Movement m
        WHERE m.SnapshotDate = @Previous;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
