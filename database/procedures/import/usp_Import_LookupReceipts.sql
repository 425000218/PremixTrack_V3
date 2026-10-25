-- ============================================================================
-- usp_Import_LookupReceipts — ngày nhận đã lưu của các phiếu POR có số trong danh sách (F03b, BR-18, Q-024), chỉ đọc.
-- Bước phân tích file POR báo lỗi dòng khi phiếu (số POR, NL) đã có ở ngày NGOÀI khoảng của file: BR-18 chỉ thay các
-- ngày trong khoảng, ghi tiếp sẽ trùng khóa UQ_POR_Key. Trả: ReceiptNumber, MaterialID, InventoryDate.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_LookupReceipts
    @Numbers dbo.ImportReceiptNumberList READONLY
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT r.ReceiptNumber, r.MaterialID, r.InventoryDate
        FROM dbo.fact_PO_Receipt r
        WHERE r.ReceiptNumber IN (SELECT n.ReceiptNumber FROM @Numbers n);
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
