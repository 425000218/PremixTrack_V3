-- ============================================================================
-- dbo.PermissionCodeList — danh sách mã quyền (table-valued parameter) của một vai trò (F01c, A1).
-- Danh mục mã quyền nằm ở code (permissions.ts); SP chỉ nhận chuỗi mã đã được lớp Service kiểm theo danh mục.
-- CREATE TYPE không có dạng CREATE OR ALTER: chỉ tạo khi chưa có, để chạy lại script được.
-- ============================================================================
IF TYPE_ID(N'dbo.PermissionCodeList') IS NULL
    CREATE TYPE dbo.PermissionCodeList AS TABLE (
        Code NVARCHAR(50) NOT NULL PRIMARY KEY
    );
GO
