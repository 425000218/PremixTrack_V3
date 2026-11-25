-- ============================================================================
-- usp_DeliveryPlan_PoOptions — PO còn lại của một cặp (nhà máy, nguyên liệu) để chọn vào dòng kế hoạch giao (F07, US-LOC-01, AC-LOC-01.1; đặc tả 5.7).
-- Lấy từ bản PO Pending mới nhất (BR-17: nạp theo bộ), chỉ PO còn lại > 0, một PO cộng các dòng ngày giao. Xếp FIFO theo ngày tạo PO tăng dần
-- (DeliveryDate của file là ngày tạo PO), PO không có ngày xếp cuối, rồi theo số PO. Chỉ đọc, dữ liệu thô; quyền và phạm vi nhà máy do Service kiểm.
-- Trả: PONumber, DocType, SupplierID, SupplierCode, SupplierName, SupplierShortName, RemainingQtyKg, CreatedDate.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DeliveryPlan_PoOptions
    @FactoryID  INT,
    @MaterialID INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        DECLARE @Latest DATE = (SELECT MAX(SnapshotDate) FROM dbo.fact_PO_Pending);

        SELECT pp.PONumber, MIN(pp.DocType) AS DocType, pp.SupplierID, s.SupplierCode, s.SupplierName, s.ShortName AS SupplierShortName,
               SUM(pp.RemainingQtyKg) AS RemainingQtyKg, CONVERT(NVARCHAR(10), MIN(pp.DeliveryDate), 23) AS CreatedDate
        FROM dbo.fact_PO_Pending pp
        JOIN dbo.dim_Supplier s ON s.SupplierID = pp.SupplierID
        WHERE pp.SnapshotDate = @Latest AND pp.FactoryID = @FactoryID AND pp.MaterialID = @MaterialID AND pp.RemainingQtyKg > 0
        GROUP BY pp.PONumber, pp.SupplierID, s.SupplierCode, s.SupplierName, s.ShortName
        ORDER BY CASE WHEN MIN(pp.DeliveryDate) IS NULL THEN 1 ELSE 0 END, MIN(pp.DeliveryDate), pp.PONumber;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
