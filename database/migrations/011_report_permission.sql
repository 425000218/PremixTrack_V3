-- ============================================================================
-- Migration 011 — mã quyền report.view (F10 Báo cáo, Gói module M15 bước B1; BR-75; AC-RPT-00.4) cho DB ĐÃ TẠO: ma trận 77 → 81 dòng.
--   ADMIN   : report.view → 35 + 1 = 36 (BR-58: ADMIN có mọi mã trong code; thêm dòng để dữ liệu khớp seed)
--   PLANNER : report.view → 24 + 1 = 25
--   FACTORY : report.view → 11 + 1 = 12 (phạm vi ASSIGNED áp ở server, BR-75)
--   VIEWER  : report.view →  7 + 1 =  8
-- Chỉ THÊM 4 dòng quyền: không thêm bảng, cột, ràng buộc, chỉ mục (baseline.json không đổi, G2); không xóa, không đè dòng khác.
-- Vai trò tự tạo (vd. FULL, XEM_NM) KHÔNG được gán tự động: ADMIN tick ở màn hình Phân quyền nếu cần.
-- Seed 02_sys_Role.sql đã có sẵn 4 dòng này cho DB mới. Chạy lại được: lần hai không đổi gì.
-- Chạy SAU migration 001 → 010. Trước khi chạy: SAO LƯU DB — xem docs/operations/local-development.md.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001 -b (G1).
--
-- Hoàn tác (trong một transaction):
--   DELETE FROM dbo.sys_Role_Permission WHERE PermissionCode = N'report.view';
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
        (N'ADMIN',   N'report.view'),
        (N'PLANNER', N'report.view'),
        (N'FACTORY', N'report.view'),
        (N'VIEWER',  N'report.view')
    ) AS v (RoleCode, PermissionCode)
    WHERE EXISTS (SELECT 1 FROM dbo.sys_Role r WHERE r.RoleCode = v.RoleCode)
      AND NOT EXISTS (SELECT 1 FROM dbo.sys_Role_Permission p WITH (UPDLOCK, HOLDLOCK)
                      WHERE p.RoleCode = v.RoleCode AND p.PermissionCode = v.PermissionCode);

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 011: quyền report.view (ADMIN, PLANNER, FACTORY, VIEWER) đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
