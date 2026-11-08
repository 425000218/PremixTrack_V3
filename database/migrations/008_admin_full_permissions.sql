-- ============================================================================
-- Migration 008 — ADMIN luôn có MỌI quyền (BR-58; chủ dự án quyết 08/11/2026, thay bộ 21 quyền của Q2/Q-028) cho DB ĐÃ TẠO.
--   Quyền hiệu lực của ADMIN tính trong code (= toàn bộ danh mục PERMISSIONS, bỏ qua dòng CSDL, A4); migration này chỉ làm cho
--   DỮ LIỆU khớp: thêm 10 dòng sys_Role_Permission còn thiếu của ADMIN → ADMIN 21 → 31 dòng (tổng ma trận gốc 57 → 67).
--   10 mã thêm: demand-override.edit, import.run, factory-material.edit, block.create, block.release, delivery-plan.edit,
--               purchase-request.create, purchase-request.status, purchase-request.export, purchase-need.edit.
-- Chỉ THÊM dòng (và đổi chữ mô tả ADMIN nếu còn nguyên chữ cũ), không xóa, không đụng vai trò khác (kể cả vai trò tự tạo).
-- Chạy lại được: lần hai không đổi gì. Phạm vi nhà máy của ADMIN đã là ALL (seed 02), không đổi.
-- Chạy SAU migration 003, 005. Trước khi chạy: SAO LƯU DB — xem docs/operations/local-development.md.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001. Seed 02_sys_Role.sql đã có sẵn ma trận mới cho DB mới.
-- Hoàn tác (nếu cần): DELETE các 10 dòng trên của RoleCode = N'ADMIN' khỏi dbo.sys_Role_Permission; code tính quyền ADMIN
--   cần được hoàn lại về bộ 21 mã (git revert PR) — nếu chỉ xóa dòng mà giữ code mới thì ADMIN vẫn đủ quyền.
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
        (N'ADMIN', N'demand-override.edit'),
        (N'ADMIN', N'import.run'),
        (N'ADMIN', N'factory-material.edit'),
        (N'ADMIN', N'block.create'),
        (N'ADMIN', N'block.release'),
        (N'ADMIN', N'delivery-plan.edit'),
        (N'ADMIN', N'purchase-request.create'),
        (N'ADMIN', N'purchase-request.status'),
        (N'ADMIN', N'purchase-request.export'),
        (N'ADMIN', N'purchase-need.edit')
    ) AS v (RoleCode, PermissionCode)
    WHERE EXISTS (SELECT 1 FROM dbo.sys_Role r WHERE r.RoleCode = v.RoleCode)
      AND NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK)
                      WHERE p.RoleCode = v.RoleCode AND p.PermissionCode = v.PermissionCode);

    -- Mô tả ADMIN nhắc "bộ 21 quyền": đổi chữ, chỉ khi vẫn đúng chữ cũ (không đè mô tả đã sửa tay).
    UPDATE dbo.sys_Role
    SET Description = N'Vai trò hệ thống, luôn có đủ mọi quyền (tính trong code), không sửa quyền, không xóa'
    WHERE RoleCode = N'ADMIN'
      AND Description = N'Vai trò hệ thống, bộ 21 quyền cố định (tính trong code), không sửa quyền, không xóa';

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 008: ADMIN có đủ dòng quyền (31).';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
