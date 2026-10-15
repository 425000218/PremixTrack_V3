-- ============================================================================
-- Tạo SQL login cho ỨNG DỤNG và user trong PremixTrack_V3 — CHỦ DỰ ÁN CHẠY (cần quyền securityadmin + db_owner).
-- Tên login, mật khẩu lấy từ biến môi trường của sqlcmd, KHÔNG ghi trong file:
--   $env:PT_APP_LOGIN = 'premixtrack_v3_app'; $env:PT_APP_PASSWORD = '<mật khẩu mạnh>'   (PowerShell, chỉ trong phiên đó)
-- Quyền tối thiểu: chỉ EXECUTE stored procedure trong schema dbo (GV-03: mọi thao tác dữ liệu qua SP) và
-- VIEW DEFINITION (đọc metadata). KHÔNG cấp db_datareader / db_datawriter / db_owner cho login ứng dụng.
-- Chạy lại được: login, user đã có thì bỏ qua; quyền GRANT lặp lại không lỗi.
-- ============================================================================
SET NOCOUNT ON;
USE master;
GO

IF DB_ID(N'PremixTrack_V3') IS NULL
    THROW 50404, N'Chưa có database PremixTrack_V3: chạy database/schema/PremixTrack_V3_Schema.sql trước.', 1;
GO

IF SUSER_ID(N'$(PT_APP_LOGIN)') IS NULL
BEGIN
    CREATE LOGIN [$(PT_APP_LOGIN)] WITH PASSWORD = N'$(PT_APP_PASSWORD)',
        DEFAULT_DATABASE = PremixTrack_V3, CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;
    PRINT N'>>> Đã tạo login $(PT_APP_LOGIN).';
END
ELSE
    PRINT N'>>> Login $(PT_APP_LOGIN) đã có, không đổi mật khẩu.';
GO

USE PremixTrack_V3;
GO

IF USER_ID(N'$(PT_APP_LOGIN)') IS NULL
    CREATE USER [$(PT_APP_LOGIN)] FOR LOGIN [$(PT_APP_LOGIN)] WITH DEFAULT_SCHEMA = dbo;
GO

GRANT EXECUTE ON SCHEMA::dbo TO [$(PT_APP_LOGIN)];   -- gồm stored procedure và table type (TVP) trong dbo
GRANT VIEW DEFINITION TO [$(PT_APP_LOGIN)];
PRINT N'>>> User $(PT_APP_LOGIN) trong PremixTrack_V3: EXECUTE trên dbo, VIEW DEFINITION.';
GO
