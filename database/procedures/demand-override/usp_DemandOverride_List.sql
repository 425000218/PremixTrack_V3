-- ============================================================================
-- usp_DemandOverride_List — danh sách dòng nhu cầu tháng sửa tay, chỉ đọc (F04b, US-LOC-03, US-VIE-02; BR-05a, đặc tả 5.4).
-- Mỗi dòng của fact_Demand_Override là một lần sửa hoặc bỏ (chỉ thêm dòng, G2a); DemandQtyKg NULL = "bỏ sửa tay".
-- Lọc: @FactoryID, @MaterialID, @PeriodMonth (ngày 1 của tháng). Tìm: mã NL, tên NL, lý do, người sửa.
-- Phạm vi nhà máy (G5): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó (cùng mẫu usp_Block_List); Service kiểm lại.
-- Sắp xếp động bằng CASE (không SQL động). SP KHÔNG chọn "dòng đang áp dụng" (BR-05b: domain/demandOverride.ts, G3).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_DemandOverride_List
    @Search      NVARCHAR(100) = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @PeriodMonth DATE          = NULL,
    @OnlyUserID  INT           = NULL,
    @SortColumn  NVARCHAR(20)  = N'createdAt',
    @SortDesc    BIT           = 1,
    @Offset      INT           = 0,
    @Limit       INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT o.OverrideID
        INTO #Matched
        FROM dbo.fact_Demand_Override o
        JOIN dbo.dim_Material m ON m.MaterialID = o.MaterialID
        JOIN dbo.sys_User     u ON u.UserID     = o.CreatedBy
        WHERE (@FactoryID IS NULL OR o.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR o.MaterialID = @MaterialID)
          AND (@PeriodMonth IS NULL OR o.PeriodMonth = @PeriodMonth)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = o.FactoryID))
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\'
               OR o.Reason       LIKE @Pattern ESCAPE N'\'
               OR u.Username     LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT o.OverrideID, o.FactoryID, f.FactoryCode, f.FactoryName,
               o.MaterialID, m.MaterialCode, m.MaterialName,
               o.PeriodMonth, o.EffectiveDate, o.DemandQtyKg, o.Reason,
               u.Username AS CreatedByName, o.CreatedAt
        FROM #Matched x
        JOIN dbo.fact_Demand_Override o ON o.OverrideID = x.OverrideID
        JOIN dbo.dim_Factory  f ON f.FactoryID  = o.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = o.MaterialID
        JOIN dbo.sys_User     u ON u.UserID     = o.CreatedBy
        ORDER BY
            CASE WHEN @SortColumn = N'demandKg' AND o.DemandQtyKg IS NULL THEN 1 ELSE 0 END,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode' THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode' THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName' THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName' THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'periodMonth'  THEN o.PeriodMonth END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'periodMonth'  THEN o.PeriodMonth END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'effectiveDate' THEN o.EffectiveDate END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'effectiveDate' THEN o.EffectiveDate END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'demandKg'     THEN o.DemandQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'demandKg'     THEN o.DemandQtyKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'createdAt'    THEN o.CreatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'createdAt'    THEN o.CreatedAt END DESC,
            o.OverrideID DESC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
