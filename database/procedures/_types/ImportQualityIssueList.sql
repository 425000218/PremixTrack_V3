-- ============================================================================
-- dbo.ImportQualityIssueList — cảnh báo chất lượng của một lần nạp (kiểm chéo BR-15d, cặp ngoài Plant Items BR-21a; TVP, F03b).
-- Severity do Service đặt (Q-004 chưa chốt: mọi cảnh báo là WARNING như bản FE).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportQualityIssueList') IS NULL
    CREATE TYPE dbo.ImportQualityIssueList AS TABLE (
        RuleCode    NVARCHAR(30)   NOT NULL,
        Severity    NVARCHAR(10)   NOT NULL,
        FactoryID   INT            NULL,
        MaterialID  INT            NULL,
        Detail      NVARCHAR(1000) NULL
    );
GO
