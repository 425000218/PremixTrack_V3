-- ============================================================================
-- dbo.ImportReceiptNumberList — danh sách số POR cần tra ngày nhận đã lưu (TVP, F03b, Q-024).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportReceiptNumberList') IS NULL
    CREATE TYPE dbo.ImportReceiptNumberList AS TABLE (
        ReceiptNumber NVARCHAR(30) NOT NULL PRIMARY KEY
    );
GO
