-- ============================================================================
-- SEED 02 — 4 vai trò khởi tạo và 81 dòng quyền (36 + 25 + 12 + 8, sau F10 / migration 011; 77 sau F09 / migration 009; bước 5a: 20 + 18 + 10 + 6; ma trận bước 5a, đặc tả 3.3b, Q2 → Q4, Q7).
-- Nguồn: PremixTrack-FE database/lean/PremixTrack_Lean_Schema.sql, tách khỏi schema ở bản 3 (Phụ lục A.3).
-- Đáp án đối chiếu: server/src/modules/auth/domain/permissions.ts (36 mã); server/tests/fixtures/seedRoles.ts; docs/domain/roles-permissions.md.
-- Chạy lại được: chỉ chèn vai trò, quyền còn thiếu; KHÔNG sửa, KHÔNG xóa vai trò/quyền người dùng đã đổi.
-- Không tạo tài khoản: tài khoản ADMIN đầu tiên tạo ở bước F01 (Phụ lục B: không chép sys_User của dự án cũ).
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    INSERT INTO dbo.sys_Role (RoleCode, RoleName, Description, FactoryScope, IsSystem)
    SELECT v.RoleCode, v.RoleName, v.Description, v.FactoryScope, v.IsSystem
    FROM (VALUES
        (N'ADMIN',   N'Quản trị hệ thống', N'Vai trò hệ thống, luôn có đủ mọi quyền (tính trong code), không sửa quyền, không xóa', N'ALL',      CAST(1 AS BIT)),
        (N'PLANNER', N'Kế hoạch cung ứng', N'Lập kế hoạch, mua hàng nội bộ',                           N'ALL',      CAST(0 AS BIT)),
        (N'FACTORY', N'Nhà máy',           N'Người dùng tại nhà máy, chỉ thấy nhà máy được gán',       N'ASSIGNED', CAST(0 AS BIT)),
        (N'VIEWER',  N'Chỉ xem',           N'Ban quản lý, chỉ xem',                                    N'ALL',      CAST(0 AS BIT))
    ) AS v (RoleCode, RoleName, Description, FactoryScope, IsSystem)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.sys_Role r WITH (UPDLOCK, HOLDLOCK) WHERE r.RoleCode = v.RoleCode);

    -- Chỉ gán quyền mặc định cho vai trò vừa tạo ở trên hoặc chưa có quyền nào (không ghi đè ma trận quyền đã sửa).
    INSERT INTO dbo.sys_Role_Permission (RoleCode, PermissionCode)
    SELECT v.RoleCode, v.PermissionCode
    FROM (VALUES
        (N'ADMIN', N'dashboard.view'), (N'ADMIN', N'position.view'), (N'ADMIN', N'demand-override.edit'),
        (N'ADMIN', N'import.view'), (N'ADMIN', N'import.run'), (N'ADMIN', N'catalog.view'),
        (N'ADMIN', N'material.edit'), (N'ADMIN', N'supplier.edit'), (N'ADMIN', N'factory-material.edit'),
        (N'ADMIN', N'threshold.edit'), (N'ADMIN', N'system-config.edit'), (N'ADMIN', N'block.view'),
        (N'ADMIN', N'block.create'), (N'ADMIN', N'block.release'), (N'ADMIN', N'delivery-plan.view'),
        (N'ADMIN', N'delivery-plan.edit'), (N'ADMIN', N'purchase-request.view'), (N'ADMIN', N'purchase-request.create'),
        (N'ADMIN', N'purchase-request.status'), (N'ADMIN', N'purchase-request.export'), (N'ADMIN', N'purchase-need.view'),
        (N'ADMIN', N'purchase-need.edit'), (N'ADMIN', N'transfer.view'),
        (N'ADMIN', N'user.view'), (N'ADMIN', N'user.create'), (N'ADMIN', N'user.update'),
        (N'ADMIN', N'user.delete'), (N'ADMIN', N'role.view'), (N'ADMIN', N'role.manage'),
        (N'ADMIN', N'api-docs.view'), (N'ADMIN', N'audit.view'),
        (N'ADMIN', N'transfer-request.view'), (N'ADMIN', N'transfer-request.create'), (N'ADMIN', N'transfer-request.status'),
        (N'ADMIN', N'transfer-request.export'), (N'ADMIN', N'report.view'),
        (N'PLANNER', N'dashboard.view'), (N'PLANNER', N'position.view'), (N'PLANNER', N'demand-override.edit'),
        (N'PLANNER', N'import.view'), (N'PLANNER', N'import.run'), (N'PLANNER', N'catalog.view'),
        (N'PLANNER', N'factory-material.edit'), (N'PLANNER', N'threshold.edit'), (N'PLANNER', N'block.view'),
        (N'PLANNER', N'block.create'), (N'PLANNER', N'block.release'), (N'PLANNER', N'delivery-plan.view'),
        (N'PLANNER', N'delivery-plan.edit'), (N'PLANNER', N'purchase-request.view'), (N'PLANNER', N'purchase-request.create'),
        (N'PLANNER', N'purchase-request.status'), (N'PLANNER', N'purchase-request.export'), (N'PLANNER', N'purchase-need.view'),
        (N'PLANNER', N'purchase-need.edit'), (N'PLANNER', N'transfer.view'),
        (N'PLANNER', N'transfer-request.view'), (N'PLANNER', N'transfer-request.create'), (N'PLANNER', N'transfer-request.status'),
        (N'PLANNER', N'transfer-request.export'), (N'PLANNER', N'report.view'),
        (N'FACTORY', N'dashboard.view'), (N'FACTORY', N'position.view'), (N'FACTORY', N'demand-override.edit'),
        (N'FACTORY', N'catalog.view'), (N'FACTORY', N'block.view'), (N'FACTORY', N'block.create'),
        (N'FACTORY', N'block.release'), (N'FACTORY', N'delivery-plan.view'), (N'FACTORY', N'delivery-plan.edit'),
        (N'FACTORY', N'transfer.view'), (N'FACTORY', N'transfer-request.view'), (N'FACTORY', N'report.view'),
        (N'VIEWER', N'dashboard.view'), (N'VIEWER', N'position.view'), (N'VIEWER', N'catalog.view'),
        (N'VIEWER', N'block.view'), (N'VIEWER', N'delivery-plan.view'), (N'VIEWER', N'transfer.view'),
        (N'VIEWER', N'transfer-request.view'), (N'VIEWER', N'report.view')
    ) AS v (RoleCode, PermissionCode)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK) WHERE p.RoleCode = v.RoleCode);

    COMMIT TRANSACTION;
    PRINT N'>>> Seed 02: vai trò và quyền khởi tạo đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
