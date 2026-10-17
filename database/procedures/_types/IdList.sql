-- ============================================================================
-- dbo.IdList — danh sách mã số nguyên (table-valued parameter), ví dụ danh sách nhà máy gán cho tài khoản (F01b).
-- CREATE TYPE không có dạng CREATE OR ALTER: chỉ tạo khi chưa có, để chạy lại script được.
-- Login ứng dụng dùng được kiểu này nhờ quyền EXECUTE trên schema dbo (database/scripts/01_create_app_login.sql).
-- ============================================================================
IF TYPE_ID(N'dbo.IdList') IS NULL
    CREATE TYPE dbo.IdList AS TABLE (
        Id INT NOT NULL PRIMARY KEY
    );
GO
