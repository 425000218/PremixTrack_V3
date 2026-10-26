-- ============================================================================
-- usp_Threshold_List — ngưỡng ghi đè theo cặp (nhà máy, NL), chỉ đọc (F02b, US-SUP-09; BR-12, BR-12a, BR-35, BR-36a).
-- Trả đúng các cột của cfg_Stock_Threshold + mã, tên; KHÔNG tính ngưỡng hiệu lực (G3, domain làm). Lọc @FactoryID, @MaterialID;
-- tìm mã NM, mã NL, tên NL, ghi chú. Phạm vi nhà máy (G5): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó
-- (cùng mẫu usp_FactoryMaterial_List); lớp Service kiểm lại. Sắp xếp động bằng CASE (không SQL động).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả (dùng để kiểm BR-12b).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Threshold_List
    @Search     NVARCHAR(100) = NULL,
    @FactoryID  INT           = NULL,
    @MaterialID INT           = NULL,
    @OnlyUserID INT           = NULL,
    @SortColumn NVARCHAR(20)  = N'factoryCode',
    @SortDesc   BIT           = 0,
    @Offset     INT           = 0,
    @Limit      INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT t.ThresholdID
        INTO #Matched
        FROM dbo.cfg_Stock_Threshold t
        JOIN dbo.dim_Factory  f ON f.FactoryID  = t.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = t.MaterialID
        WHERE (@FactoryID IS NULL OR t.FactoryID = @FactoryID)
          AND (@MaterialID IS NULL OR t.MaterialID = @MaterialID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = t.FactoryID))
          AND (@Pattern IS NULL
               OR f.FactoryCode  LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\'
               OR t.Note         LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT t.ThresholdID, t.FactoryID, f.FactoryCode, f.FactoryName, t.MaterialID, m.MaterialCode, m.MaterialName,
               t.WarningDays, t.OverstockDays, t.SafetyDays, t.DeliveryDays, t.DeliveryQtyKg, t.Note,
               u.Username AS UpdatedByName, t.UpdatedAt
        FROM #Matched x
        JOIN dbo.cfg_Stock_Threshold t ON t.ThresholdID = x.ThresholdID
        JOIN dbo.dim_Factory  f ON f.FactoryID  = t.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = t.MaterialID
        LEFT JOIN dbo.sys_User u ON u.UserID    = t.UpdatedBy
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryCode'   THEN f.FactoryCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'   THEN f.FactoryCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode'  THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode'  THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName'  THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName'  THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'warningDays'   THEN t.WarningDays END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'warningDays'   THEN t.WarningDays END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'overstockDays' THEN t.OverstockDays END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'overstockDays' THEN t.OverstockDays END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'safetyDays'    THEN t.SafetyDays END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'safetyDays'    THEN t.SafetyDays END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'deliveryQtyKg' THEN t.DeliveryQtyKg END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'deliveryQtyKg' THEN t.DeliveryQtyKg END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'updatedAt'     THEN t.UpdatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'updatedAt'     THEN t.UpdatedAt END DESC,
            f.FactoryCode, m.MaterialCode
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;

        DROP TABLE #Matched;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
