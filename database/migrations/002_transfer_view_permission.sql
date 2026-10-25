-- ============================================================================
-- Migration 002 — thêm mã quyền transfer.view (plan TASK-TO, T2) cho DB ĐÃ TẠO.
-- ADMIN, PLANNER, VIEWER: xem tất cả TO; FACTORY: xem TO theo nhà máy được gán (BR-45, lọc ở lớp Service và SP).
-- Quyền mới là dữ liệu khởi tạo: không đụng ma trận quyền khác. Chạy lại được (NOT EXISTS).
-- Chỉ chạy khi chủ dự án duyệt. Seed 02_sys_Role.sql đã có sẵn dòng này cho DB mới.
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    INSERT INTO dbo.sys_Role_Permission (RoleCode, PermissionCode)
    SELECT v.RoleCode, v.PermissionCode
    FROM (VALUES
        (N'ADMIN',   N'transfer.view'),
        (N'PLANNER', N'transfer.view'),
        (N'FACTORY', N'transfer.view'),
        (N'VIEWER',  N'transfer.view')
    ) AS v (RoleCode, PermissionCode)
    WHERE EXISTS (SELECT 1 FROM dbo.sys_Role r WHERE r.RoleCode = v.RoleCode)
      AND NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK)
                      WHERE p.RoleCode = v.RoleCode AND p.PermissionCode = v.PermissionCode);

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 002: quyền transfer.view đã gán cho 4 vai trò khởi tạo.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
