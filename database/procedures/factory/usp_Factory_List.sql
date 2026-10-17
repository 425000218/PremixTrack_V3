-- ============================================================================
-- usp_Factory_List — danh sách nhà máy có lọc, tìm, sắp xếp, phân trang (A5, E.2 F02; GV-08).
-- Bước 2 dùng làm ô chọn nhà máy ở màn hình Tài khoản (plan TASK-B02 D2); bước 3 thêm cột sắp xếp cho tab Nhà máy của màn hình Danh mục (plan TASK-B03 E8).
-- Phạm vi nhà máy do lớp Service quyết (domain factoryScope): @OnlyUserID khác NULL → chỉ nhà máy gán cho tài khoản đó.
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Factory_List
    @Search     NVARCHAR(100) = NULL,
    @Region     NVARCHAR(10)  = NULL,
    @IsActive   BIT           = NULL,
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

        SELECT f.FactoryID
        INTO #Matched
        FROM dbo.dim_Factory f
        WHERE (@Region IS NULL OR f.Region = @Region)
          AND (@IsActive IS NULL OR f.IsActive = @IsActive)
          AND (@OnlyUserID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = f.FactoryID))
          AND (@Pattern IS NULL
               OR f.FactoryCode   LIKE @Pattern ESCAPE N'\'
               OR f.WarehouseCode LIKE @Pattern ESCAPE N'\'
               OR f.FactoryName   LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT f.FactoryID, f.FactoryCode, f.WarehouseCode, f.FactoryName, f.Region, f.PlantType, f.IsActive
        FROM #Matched m
        JOIN dbo.dim_Factory f ON f.FactoryID = m.FactoryID
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryName' THEN f.FactoryName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryName' THEN f.FactoryName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'region'      THEN f.Region END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'region'      THEN f.Region END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'warehouseCode' THEN f.WarehouseCode END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'warehouseCode' THEN f.WarehouseCode END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'plantType'   THEN f.PlantType END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'plantType'   THEN f.PlantType END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'isActive'    THEN f.IsActive END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'isActive'    THEN f.IsActive END DESC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryCode' THEN f.FactoryCode END DESC,
            f.FactoryCode ASC,
            f.FactoryID ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
