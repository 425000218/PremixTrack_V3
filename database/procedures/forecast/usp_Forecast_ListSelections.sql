-- ============================================================================
-- usp_Forecast_ListSelections — lịch sử chọn file chốt dự báo, chỉ đọc (F03b, US-SUP-11; BR-55, BR-57).
-- Lọc: @PeriodMonth, @FactoryID (NULL = tất cả). Mới nhất trước (ngày hiệu lực, rồi SelectionID). Chỉ trả dòng thô; "đang dùng" do
-- domain/forecastSelection.ts quyết, không tính ở đây (G3). VersionDate NULL = dòng "về mặc định".
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Forecast_ListSelections
    @PeriodMonth DATE = NULL,
    @FactoryID   INT  = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT s.SelectionID, s.PeriodMonth, s.FactoryID, f.FactoryCode, f.FactoryName, s.VersionDate, s.EffectiveDate, s.Reason,
               u.Username AS SelectedByUsername, u.FullName AS SelectedByName, s.SelectedAt
        FROM dbo.cfg_Forecast_Selection s
        JOIN dbo.dim_Factory f ON f.FactoryID = s.FactoryID
        JOIN dbo.sys_User u ON u.UserID = s.SelectedBy
        WHERE (@PeriodMonth IS NULL OR s.PeriodMonth = @PeriodMonth)
          AND (@FactoryID IS NULL OR s.FactoryID = @FactoryID)
        ORDER BY s.PeriodMonth DESC, f.FactoryCode, s.EffectiveDate DESC, s.SelectionID DESC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
