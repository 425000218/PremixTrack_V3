-- ============================================================================
-- usp_FactoryMaterial_List — cặp nhà máy – nguyên liệu kèm trạng thái theo dõi (DM-09, BR-31), chỉ đọc; có lọc, tìm,
-- sắp xếp, phân trang (A5, E.2 F02; GV-08).
-- Phạm vi nhà máy do lớp Service quyết (domain factoryScope, canAccessFactory): @OnlyUserID khác NULL → chỉ cặp của
-- nhà máy gán cho tài khoản đó (cùng mẫu usp_Factory_List). Trả cả cặp đã tắt và cặp ngưng theo Master (plan TASK-B03 E7).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_FactoryMaterial_List
    @Search        NVARCHAR(100) = NULL,
    @FactoryID     INT           = NULL,
    @Category      NVARCHAR(50)  = NULL,
    @MaterialGroup NVARCHAR(20)  = NULL,
    @IsTracked     BIT           = NULL,
    @IsActive      BIT           = NULL,
    @OnlyUserID    INT           = NULL,
    @SortColumn    NVARCHAR(20)  = N'factoryCode',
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

        SELECT fm.FactoryID, fm.MaterialID
        INTO #Matched
        FROM dbo.dim_Factory_Material fm
        JOIN dbo.dim_Factory f  ON f.FactoryID  = fm.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID
        WHERE (@FactoryID IS NULL OR fm.FactoryID = @FactoryID)
          AND (@Category IS NULL OR m.Category = @Category)
          AND (@MaterialGroup IS NULL OR m.MaterialGroup = @MaterialGroup)
          AND (@IsTracked IS NULL OR fm.IsTracked = @IsTracked)
          AND (@IsActive IS NULL OR fm.IsActive = @IsActive)
          AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = fm.FactoryID))
          AND (@Pattern IS NULL
               OR f.FactoryCode  LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT fm.FactoryID, f.FactoryCode, f.FactoryName, fm.MaterialID, m.MaterialCode, m.MaterialName,
               m.Category, m.MaterialGroup, fm.IsTracked, fm.IsActive
        FROM #Matched x
        JOIN dbo.dim_Factory_Material fm ON fm.FactoryID = x.FactoryID AND fm.MaterialID = x.MaterialID
        JOIN dbo.dim_Factory f  ON f.FactoryID  = fm.FactoryID
        JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialCode' THEN m.MaterialCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialCode' THEN m.MaterialCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'materialName' THEN m.MaterialName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'materialName' THEN m.MaterialName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'category'     THEN m.Category END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'category'     THEN m.Category END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'isTracked'    THEN fm.IsTracked END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'isTracked'    THEN fm.IsTracked END DESC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode'  THEN f.FactoryCode END DESC,
            f.FactoryCode ASC,
            m.MaterialCode ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
