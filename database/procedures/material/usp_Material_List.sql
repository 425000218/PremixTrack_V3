-- ============================================================================
-- usp_Material_List — danh mục nguyên liệu, chỉ đọc (BR-31), có lọc, tìm, sắp xếp, phân trang (A5, E.2 F02; GV-08).
-- Lọc Category, Nhóm (BR-32). NL là danh mục chung, không lọc theo phạm vi nhà máy (plan TASK-B03 E2).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Material_List
    @Search        NVARCHAR(100) = NULL,
    @Category      NVARCHAR(50)  = NULL,
    @MaterialGroup NVARCHAR(20)  = NULL,
    @IsActive      BIT           = NULL,
    @SortColumn    NVARCHAR(20)  = N'materialCode',
    @SortDesc      BIT           = 0,
    @Offset        INT           = 0,
    @Limit         INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT m.MaterialID
        INTO #Matched
        FROM dbo.dim_Material m
        WHERE (@Category IS NULL OR m.Category = @Category)
          AND (@MaterialGroup IS NULL OR m.MaterialGroup = @MaterialGroup)
          AND (@IsActive IS NULL OR m.IsActive = @IsActive)
          AND (@Pattern IS NULL
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT m.MaterialID, m.MaterialCode, m.MaterialName, m.Category, m.MaterialGroup, m.PackingSpec, m.BagKg,
               m.ItemType, m.PIC, m.DisplayDecimals, m.IsActive
        FROM #Matched x
        JOIN dbo.dim_Material m ON m.MaterialID = x.MaterialID
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName'  THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName'  THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'category'      THEN m.Category END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'category'      THEN m.Category END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialGroup' THEN m.MaterialGroup END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialGroup' THEN m.MaterialGroup END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'isActive'      THEN m.IsActive END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'isActive'      THEN m.IsActive END DESC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode'  THEN m.MaterialCode END DESC,
            m.MaterialCode ASC,
            m.MaterialID ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
