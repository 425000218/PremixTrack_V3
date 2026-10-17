-- ============================================================================
-- usp_User_List — danh sách tài khoản có lọc, tìm, sắp xếp, phân trang (F01b, đặc tả 5.1, E.2, GV-08).
-- Trả HAI tập kết quả: (1) TotalItems = số dòng khớp bộ lọc; (2) các dòng của trang.
-- Không có PasswordHash (BR-29). FactoryIds là chuỗi phân tách bằng dấu phẩy (STRING_AGG, có từ SQL Server 2017).
-- @SortColumn do lớp Controller kiểm theo danh sách cho phép; giá trị lạ ở đây rơi về sắp theo Username.
-- @Limit NULL = lấy tất cả. Tìm kiếm khớp một phần (không phân biệt hoa thường theo collation của DB),
-- ký tự đại diện của LIKE (%, _, [) trong từ khóa được thoát để tìm đúng chữ người dùng gõ.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_List
    @Search     NVARCHAR(100) = NULL,
    @RoleCode   NVARCHAR(30)  = NULL,
    @IsActive   BIT           = NULL,
    @FactoryID  INT           = NULL,   -- chỉ tài khoản được gán nhà máy này (sys_User_Factory)
    @SortColumn NVARCHAR(20)  = N'username',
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

        SELECT u.UserID
        INTO #Matched
        FROM dbo.sys_User u
        WHERE (@RoleCode IS NULL OR u.RoleCode = @RoleCode)
          AND (@IsActive IS NULL OR u.IsActive = @IsActive)
          AND (@FactoryID IS NULL OR EXISTS (SELECT 1 FROM dbo.sys_User_Factory uf WHERE uf.UserID = u.UserID AND uf.FactoryID = @FactoryID))
          AND (@Pattern IS NULL
               OR u.Username LIKE @Pattern ESCAPE N'\'
               OR u.FullName LIKE @Pattern ESCAPE N'\'
               OR u.Email    LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT u.UserID, u.Username, u.FullName, u.Email, u.RoleCode, r.RoleName, r.FactoryScope, u.IsActive,
               u.CreatedAt, u.UpdatedAt,
               (SELECT STRING_AGG(CAST(uf.FactoryID AS NVARCHAR(10)), N',') WITHIN GROUP (ORDER BY uf.FactoryID)
                FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = u.UserID) AS FactoryIds
        FROM #Matched m
        JOIN dbo.sys_User u ON u.UserID = m.UserID
        JOIN dbo.sys_Role r ON r.RoleCode = u.RoleCode
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'fullName'  THEN u.FullName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'fullName'  THEN u.FullName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'role'      THEN r.RoleName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'role'      THEN r.RoleName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'isActive'  THEN u.IsActive END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'isActive'  THEN u.IsActive END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'createdAt' THEN u.CreatedAt END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'createdAt' THEN u.CreatedAt END DESC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'username'  THEN u.Username END DESC,
            u.Username ASC,
            u.UserID ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
