-- ============================================================================
-- Migration 006 — bảng dbo.sys_Refresh_Token (Q-012 Hybrid; US-ALL-03; kế hoạch docs/plans/TASK-AUTH-REFRESH-plan.md) cho DB ĐÃ TẠO.
-- Chỉ THÊM bảng mới và một chỉ mục; không đụng bảng, cột, ràng buộc nào có sẵn. Chạy lại được (IF OBJECT_ID, IF NOT EXISTS).
-- Giống đoạn "2.6" của database/schema/PremixTrack_V3_Schema.sql (DB mới dựng từ schema đã có bảng này).
-- Trước khi chạy: SAO LƯU DB (BACKUP DATABASE PremixTrack_V3 ...) — xem docs/operations/local-development.md.
-- Hoàn tác (chỉ khi bảng còn rỗng): DROP TABLE dbo.sys_Refresh_Token.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001.
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.sys_Refresh_Token', N'U') IS NULL
    BEGIN
        CREATE TABLE dbo.sys_Refresh_Token (
            TokenID    BIGINT IDENTITY(1,1) NOT NULL,
            UserID     INT          NOT NULL,
            TokenHash  CHAR(64)     NOT NULL,
            IssuedAt   DATETIME2(0) NOT NULL CONSTRAINT DF_Refresh_Issued DEFAULT SYSUTCDATETIME(),
            ExpiresAt  DATETIME2(0) NOT NULL,
            UsedAt     DATETIME2(0) NULL,
            RevokedAt  DATETIME2(0) NULL,
            IpAddress  NVARCHAR(45) NULL,
            CONSTRAINT PK_sys_Refresh_Token PRIMARY KEY (TokenID),
            CONSTRAINT UQ_Refresh_Hash      UNIQUE (TokenHash),
            CONSTRAINT FK_Refresh_User      FOREIGN KEY (UserID) REFERENCES dbo.sys_User(UserID),
            CONSTRAINT CK_Refresh_Expiry    CHECK (ExpiresAt > IssuedAt)
        );
    END;

    -- Thu hồi, xoay vòng đều tra theo UserID; tra theo TokenHash đã có chỉ mục của UQ_Refresh_Hash.
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Refresh_User' AND object_id = OBJECT_ID(N'dbo.sys_Refresh_Token'))
        EXEC (N'CREATE NONCLUSTERED INDEX IX_Refresh_User ON dbo.sys_Refresh_Token (UserID)');

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 006: bảng sys_Refresh_Token đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
