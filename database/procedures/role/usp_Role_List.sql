-- ============================================================================
-- usp_Role_List — danh sách vai trò kèm mã quyền đã lưu và số người dùng (đặc tả 5.1 "Danh sách vai trò", E.2; GV-08).
-- Bước 2 dùng làm ô chọn vai trò ở màn hình Tài khoản (lấy tất cả: @Limit NULL); bước 14 (F01c) thêm lọc, tìm, sắp xếp,
-- phân trang cho màn hình Phân quyền. Trả HAI tập kết quả: (1) TotalItems; (2) các dòng của trang.
-- Permissions là chuỗi phân tách bằng dấu phẩy. Quyền thật của ADMIN (bộ cố định, A4) tính ở domain/permissions.ts.
-- @SortColumn do lớp Controller kiểm theo danh sách cho phép; mặc định ADMIN (hệ thống) trước rồi theo mã.
-- Tìm khớp một phần mã, tên, mô tả; ký tự đại diện của LIKE (%, _, [) trong từ khóa được thoát.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Role_List
    @Search       NVARCHAR(100) = NULL,
    @FactoryScope NVARCHAR(10)  = NULL,
    @SortColumn   NVARCHAR(20)  = N'roleCode',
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

        SELECT r.RoleCode,
               (SELECT COUNT(*) FROM dbo.sys_User u WHERE u.RoleCode = r.RoleCode) AS UserCount
        INTO #Matched
        FROM dbo.sys_Role r
        WHERE (@FactoryScope IS NULL OR r.FactoryScope = @FactoryScope)
          AND (@Pattern IS NULL
               OR r.RoleCode LIKE @Pattern ESCAPE N'\'
               OR r.RoleName LIKE @Pattern ESCAPE N'\'
               OR r.Description LIKE @Pattern ESCAPE N'\');

        SELECT COUNT(*) AS TotalItems FROM #Matched;

        SELECT r.RoleCode, r.RoleName, r.Description, r.FactoryScope, r.IsSystem,
               (SELECT STRING_AGG(CAST(rp.PermissionCode AS NVARCHAR(MAX)), N',') WITHIN GROUP (ORDER BY rp.PermissionCode)
                FROM dbo.sys_Role_Permission rp
                WHERE rp.RoleCode = r.RoleCode) AS Permissions,
               m.UserCount
        FROM #Matched m
        JOIN dbo.sys_Role r ON r.RoleCode = m.RoleCode
        ORDER BY
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'roleName'     THEN r.RoleName END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'roleName'     THEN r.RoleName END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'factoryScope' THEN r.FactoryScope END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'factoryScope' THEN r.FactoryScope END DESC,
            CASE WHEN @SortDesc = 0 AND @SortColumn = N'userCount'    THEN m.UserCount END ASC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'userCount'    THEN m.UserCount END DESC,
            CASE WHEN @SortDesc = 1 AND @SortColumn = N'roleCode'     THEN r.RoleCode END DESC,
            r.IsSystem DESC,
            r.RoleCode ASC
        OFFSET ISNULL(@Offset, 0) ROWS
        FETCH NEXT ISNULL(@Limit, 2147483647) ROWS ONLY;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
