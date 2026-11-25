-- ============================================================================
-- usp_Supplier_List — danh mục nhà cung cấp, chỉ đọc (BR-31), có lọc, tìm, sắp xếp, phân trang (A5, E.2 F02; GV-08).
-- NCC là danh mục chung, không gắn nhà máy nên không lọc theo phạm vi (plan TASK-B03 E2).
-- ShortName (Q-130): tìm được theo tên viết tắt; @MissingShortName = 1 chỉ NCC chưa có tên viết tắt, 0 chỉ NCC đã có.
-- LeadTimeDays trả nguyên giá trị (NULL = chưa có); không thay mặc định ở đây (G3).
-- Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang. @Limit NULL = lấy tất cả.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Supplier_List
    @Search       NVARCHAR(100) = NULL,
    @SupplierType NVARCHAR(10)  = NULL,
    @IsActive     BIT           = NULL,
    @MissingShortName BIT       = NULL,
    @SortColumn   NVARCHAR(20)  = N'supplierCode',
    @SortDesc     BIT           = 0,
    @Offset       INT           = 0,
    @Limit        INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT s.SupplierID
        INTO #Matched
        FROM dbo.dim_Supplier s
        WHERE (@SupplierType IS NULL OR s.SupplierType = @SupplierType)
          AND (@IsActive IS NULL OR s.IsActive = @IsActive)
          AND (@MissingShortName IS NULL OR (@MissingShortName = 1 AND s.ShortName IS NULL) OR (@MissingShortName = 0 AND s.ShortName IS NOT NULL))
          AND (@Pattern IS NULL
               OR s.SupplierCode LIKE @Pattern ESCAPE N'\'
               OR s.SupplierName LIKE @Pattern ESCAPE N'\'
               OR s.ShortName    LIKE @Pattern ESCAPE N'\'
               OR s.VendorGroup  LIKE @Pattern ESCAPE N'\'
               OR s.Country      LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT s.SupplierID, s.SupplierCode, s.SupplierName, s.VendorGroup, s.Country, s.SupplierType, s.LeadTimeDays, s.IsActive, s.ShortName
        FROM #Matched x
        JOIN dbo.dim_Supplier s ON s.SupplierID = x.SupplierID
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'supplierName' THEN s.SupplierName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'supplierName' THEN s.SupplierName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'shortName' THEN s.ShortName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'shortName' THEN s.ShortName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'supplierType' THEN s.SupplierType END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'supplierType' THEN s.SupplierType END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'leadTimeDays' THEN s.LeadTimeDays END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'leadTimeDays' THEN s.LeadTimeDays END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'isActive'     THEN s.IsActive END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'isActive'     THEN s.IsActive END DESC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'supplierCode' THEN s.SupplierCode END DESC,
            s.SupplierCode ASC,
            s.SupplierID ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
