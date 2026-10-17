-- ============================================================================
-- usp_User_Get — một tài khoản theo UserID, cùng dạng dòng với usp_User_List (F01b).
-- Dùng để đọc lại sau khi ghi (đặc tả 5.1 "đọc lại tài khoản sau khi ghi") và để lớp Service kiểm A7, tự thao tác.
-- Trả 0 hoặc 1 dòng. Không có PasswordHash (BR-29).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_User_Get
    @UserID INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT u.UserID, u.Username, u.FullName, u.Email, u.RoleCode, r.RoleName, r.FactoryScope, u.IsActive,
               u.CreatedAt, u.UpdatedAt,
               (SELECT STRING_AGG(CAST(uf.FactoryID AS NVARCHAR(10)), N',') WITHIN GROUP (ORDER BY uf.FactoryID)
                FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = u.UserID) AS FactoryIds
        FROM dbo.sys_User u
        JOIN dbo.sys_Role r ON r.RoleCode = u.RoleCode
        WHERE u.UserID = @UserID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
