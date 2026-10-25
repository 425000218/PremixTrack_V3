-- ============================================================================
-- Migration 003 — ma trận quyền mới (bước 5a; đặc tả 3.3b; Q2, Q3, Q4, Q7) cho DB ĐÃ TẠO (59 dòng → 54 dòng).
--   ADMIN   : bỏ 9 dòng nghiệp vụ (import.run, demand-override.edit, block.create, block.release, delivery-plan.edit,
--             purchase-request.create, purchase-request.status, purchase-request.export, factory-material.edit),
--             thêm audit.view                                   → 28 - 9 + 1 = 20
--   PLANNER : thêm factory-material.edit                        → 17 + 1 = 18
--   FACTORY : thêm delivery-plan.edit, demand-override.edit     → 8 + 2 = 10
--   VIEWER  : giữ nguyên                                        → 6
-- Chỉ đụng đúng các dòng nêu trên (không xóa, không ghi đè dòng khác). Chạy lại được: lần hai không đổi gì.
-- Trước khi chạy: SAO LƯU DB (BACKUP DATABASE PremixTrack_V3 ...) — xem docs/operations/local-development.md.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001. Seed 02_sys_Role.sql đã có sẵn ma trận mới cho DB mới.
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    -- 1) ADMIN bỏ 9 mã nghiệp vụ (Q2, Q4).
    DELETE p
    FROM dbo.sys_Role_Permission p
    WHERE p.RoleCode = N'ADMIN'
      AND p.PermissionCode IN (N'import.run', N'demand-override.edit', N'block.create', N'block.release',
                               N'delivery-plan.edit', N'purchase-request.create', N'purchase-request.status',
                               N'purchase-request.export', N'factory-material.edit');

    -- 2) Thêm dòng mới: audit.view (ADMIN, Q7), factory-material.edit (PLANNER, Q4), hai mã của FACTORY (Q3).
    INSERT INTO dbo.sys_Role_Permission (RoleCode, PermissionCode)
    SELECT v.RoleCode, v.PermissionCode
    FROM (VALUES
        (N'ADMIN',   N'audit.view'),
        (N'PLANNER', N'factory-material.edit'),
        (N'FACTORY', N'delivery-plan.edit'),
        (N'FACTORY', N'demand-override.edit')
    ) AS v (RoleCode, PermissionCode)
    WHERE EXISTS (SELECT 1 FROM dbo.sys_Role r WHERE r.RoleCode = v.RoleCode)
      AND NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK)
                      WHERE p.RoleCode = v.RoleCode AND p.PermissionCode = v.PermissionCode);

    -- 3) Mô tả ADMIN: chỉ đổi khi vẫn đúng chữ của seed cũ.
    UPDATE dbo.sys_Role
    SET Description = N'Vai trò hệ thống, bộ 20 quyền cố định (tính trong code), không sửa quyền, không xóa'
    WHERE RoleCode = N'ADMIN'
      AND Description = N'Toàn quyền; vai trò hệ thống, không sửa quyền, không xóa';

    COMMIT TRANSACTION;

    -- Kiểm: kỳ vọng ADMIN 20, FACTORY 10, PLANNER 18, VIEWER 6 (tổng 54).
    SELECT RoleCode, COUNT(*) AS SoQuyen FROM dbo.sys_Role_Permission GROUP BY RoleCode ORDER BY RoleCode;
    PRINT N'>>> Migration 003: ma trận quyền mới đã áp (kỳ vọng ADMIN 20, FACTORY 10, PLANNER 18, VIEWER 6).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
