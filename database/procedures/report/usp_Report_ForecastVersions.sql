-- ============================================================================
-- usp_Report_ForecastVersions — danh sách lần nạp Forecast của báo cáo R4 "Biến động dự báo" (M15 mục 4; US-RPT-04, BR-75, BR-79), chỉ đọc.
-- Thay usp_Report_ForecastMonths (R4 so theo lần nạp xuyên tháng, Q-131). Mỗi lần nạp là một VersionDate; PeriodMonth là tháng dự báo SỚM NHẤT
-- trong lần nạp đó (BR-79: một file thường chỉ có một tháng; có nhiều tháng thì lấy tháng sớm nhất). Chỉ lấy thô, không tính gì khác (G3).
-- Tham số: @OnlyUserID (phạm vi nhà máy, BR-75, G5): khác NULL → chỉ tính dòng dự báo của nhà máy gán cho tài khoản đó (mẫu usp_Transfer_List);
--   lần nạp chỉ có dòng của nhà máy ngoài phạm vi thì không xuất hiện.
-- Trả MỘT tập kết quả: (1) VersionDate, PeriodMonth — lần nạp mới nhất trước.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_ForecastVersions
    @OnlyUserID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        -- (1)
        SELECT d.VersionDate, MIN(d.PeriodMonth) AS PeriodMonth
        FROM dbo.fact_Demand_Forecast d
        WHERE @OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = d.FactoryID)
        GROUP BY d.VersionDate
        ORDER BY d.VersionDate DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
