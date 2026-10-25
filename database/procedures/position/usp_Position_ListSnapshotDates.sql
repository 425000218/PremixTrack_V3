-- ============================================================================
-- usp_Position_ListSnapshotDates — các ngày chốt đã nạp On Hand (F04a), mới nhất trước, chỉ đọc.
-- Dùng cho ô chọn ngày chốt, ngày mặc định (dòng đầu) và quyết định 404 khi ngày chưa nạp (đặc tả 5.4, AC-POS-01.1).
-- Lấy từ fact_Inventory_SOH vì vị thế cần SOH của ngày đó (bộ 5 file nạp trong một transaction nên các bảng cùng ngày).
-- Không lọc theo nhà máy: danh sách ngày không lộ dữ liệu của nhà máy nào.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Position_ListSnapshotDates
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT DISTINCT SnapshotDate
        FROM dbo.fact_Inventory_SOH
        ORDER BY SnapshotDate DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH;
END;
GO
