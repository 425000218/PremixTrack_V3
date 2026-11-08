-- ============================================================================
-- usp_Forecast_PreviewReplace — số dòng dự báo HIỆN CÓ của version (tháng, ngày lập), theo từng nhà máy, chỉ đọc (F03b, Q-077, AC-SUP-03.4; BR-56).
-- Dùng ở bước xem trước file Forecast: file ghi vào (@PeriodMonth, @VersionDate) sẽ THAY dòng của đúng những nhà máy có trong file
-- (usp_Import_Forecast); API ghép với danh sách nhà máy trong file để báo "sẽ thay N dòng của <nhà máy>". Chỉ trả đếm thô, không công thức (G3).
-- Mỗi dòng kết quả = một nhà máy có ít nhất một dòng ở version này: FactoryID, FactoryCode, ExistingRows. Nhà máy chưa có dòng không xuất hiện.
-- Lỗi: tham số rỗng → 50400.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Forecast_PreviewReplace
    @PeriodMonth DATE,
    @VersionDate DATE
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @PeriodMonth IS NULL OR @VersionDate IS NULL
            THROW 50400, N'Thiếu tháng nhu cầu hoặc ngày lập của file Forecast', 1;

        SELECT d.FactoryID, f.FactoryCode, COUNT(*) AS ExistingRows
        FROM dbo.fact_Demand_Forecast d
        JOIN dbo.dim_Factory f ON f.FactoryID = d.FactoryID
        WHERE d.PeriodMonth = @PeriodMonth AND d.VersionDate = @VersionDate
        GROUP BY d.FactoryID, f.FactoryCode
        ORDER BY f.FactoryCode;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
