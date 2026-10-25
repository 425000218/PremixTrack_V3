-- ============================================================================
-- usp_Import_GetReceiptsBetween — các phiếu nhận có ngày nhận trong [@FromDate, @ToDate], cho kiểm chéo POR_EQ_RECEIVE
-- (F03b, BR-15d), chỉ đọc. Chạy TRONG transaction của bộ 5 file nên thấy cả phiếu vừa ghi. Trả: FactoryID, MaterialID,
-- ReceivedQtyKg. Cộng theo cặp và so với Receive của Movement: domain `checkPorEqualsReceive`.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_GetReceiptsBetween
    @FromDate DATE,
    @ToDate   DATE
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT r.FactoryID, r.MaterialID, r.ReceivedQtyKg
        FROM dbo.fact_PO_Receipt r
        WHERE r.InventoryDate BETWEEN @FromDate AND @ToDate;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
