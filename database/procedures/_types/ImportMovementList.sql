-- ============================================================================
-- dbo.ImportMovementList — các dòng số MTD của file Inventory Movement Report (TVP, F03b). Lưu nguyên số MTD (BR-15a).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportMovementList') IS NULL
    CREATE TYPE dbo.ImportMovementList AS TABLE (
        FactoryID         INT           NOT NULL,
        MaterialID        INT           NOT NULL,
        BeginQtyKg        DECIMAL(18,0) NOT NULL,
        ReceiveQtyKg      DECIMAL(18,0) NOT NULL,
        WipIssueQtyKg     DECIMAL(18,0) NOT NULL,
        TransferInQtyKg   DECIMAL(18,0) NOT NULL,
        TransferOutQtyKg  DECIMAL(18,0) NOT NULL,
        AdjustQtyKg       DECIMAL(18,0) NOT NULL,
        ClosedQtyKg       DECIMAL(18,0) NOT NULL,
        PRIMARY KEY (FactoryID, MaterialID)
    );
GO
