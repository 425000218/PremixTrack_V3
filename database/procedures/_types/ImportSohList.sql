-- ============================================================================
-- dbo.ImportSohList — các dòng SOH (SUB INV = RAW) của file On Hand đã kiểm, đã tra mã, đã làm tròn kg (TVP, F03b).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportSohList') IS NULL
    CREATE TYPE dbo.ImportSohList AS TABLE (
        FactoryID   INT           NOT NULL,
        MaterialID  INT           NOT NULL,
        SohQtyKg    DECIMAL(18,0) NOT NULL,
        PRIMARY KEY (FactoryID, MaterialID)
    );
GO
