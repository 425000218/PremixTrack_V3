-- ============================================================================
-- Migration 005 — mã quyền purchase-need.view, purchase-need.edit (F08b; Q-028) cho DB ĐÃ TẠO: ma trận 54 → 57 dòng.
--   ADMIN   : purchase-need.view                                  → 20 + 1 = 21
--   PLANNER : purchase-need.view, purchase-need.edit              → 18 + 2 = 20
--   FACTORY, VIEWER: không đổi (10, 6).
-- Chỉ THÊM 3 dòng quyền (và sửa chữ "20" → "21" trong mô tả ADMIN nếu còn nguyên), không xóa, không ghi đè dòng khác (vai trò tự tạo ở F01c không bị đụng). Chạy lại được: lần hai không đổi gì.
-- Chạy SAU migration 003 và 004. Trước khi chạy: SAO LƯU DB — xem docs/operations/local-development.md.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001. Seed 02_sys_Role.sql đã có sẵn ma trận mới cho DB mới.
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
        (N'ADMIN',   N'purchase-need.view'),
        (N'PLANNER', N'purchase-need.view'),
        (N'PLANNER', N'purchase-need.edit')
    ) AS v (RoleCode, PermissionCode)
    WHERE EXISTS (SELECT 1 FROM dbo.sys_Role r WHERE r.RoleCode = v.RoleCode)
      AND NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK)
                      WHERE p.RoleCode = v.RoleCode AND p.PermissionCode = v.PermissionCode);

    -- Mô tả ADMIN nhắc "bộ 20 quyền": đổi thành 21, chỉ khi vẫn đúng chữ của migration 003 (không đè mô tả đã sửa tay).
    UPDATE dbo.sys_Role
    SET Description = N'Vai trò hệ thống, bộ 21 quyền cố định (tính trong code), không sửa quyền, không xóa'
    WHERE RoleCode = N'ADMIN'
      AND Description = N'Vai trò hệ thống, bộ 20 quyền cố định (tính trong code), không sửa quyền, không xóa';

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 005: quyền purchase-need.view (ADMIN, PLANNER), purchase-need.edit (PLANNER) đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
