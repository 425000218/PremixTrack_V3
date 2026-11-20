-- ============================================================================
-- usp_Report_ForecastMonths — danh sách tháng có dự báo của báo cáo R4 "Biến động dự báo" (M15 mục 4; US-RPT-04, BR-75, BR-79), chỉ đọc.
-- Dùng cho ô chọn tháng của tab R4 (AC-RPT-04.5). Chỉ đếm thô số phiên bản (VersionDate khác nhau); không tính gì khác (G3).
-- Tham số: @OnlyUserID (phạm vi nhà máy, BR-75, G5): khác NULL → chỉ tính dòng dự báo của nhà máy gán cho tài khoản đó (mẫu usp_Transfer_List);
--   tháng chỉ có dự báo của nhà máy ngoài phạm vi thì không xuất hiện, số phiên bản chỉ đếm phiên bản trong phạm vi.
-- Trả MỘT tập kết quả: (1) PeriodMonth, VersionCount — mới nhất trước.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_ForecastMonths
    @OnlyUserID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        -- (1)
        SELECT d.PeriodMonth, COUNT(DISTINCT d.VersionDate) AS VersionCount
        FROM dbo.fact_Demand_Forecast d
        WHERE @OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = d.FactoryID)
        GROUP BY d.PeriodMonth
        ORDER BY d.PeriodMonth DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
