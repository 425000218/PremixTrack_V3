-- ============================================================================
-- dbo.ImportTransferList — các dòng TO (số TO, NL) của file TransferOrderInquiry (TVP, F03b).
-- ============================================================================
IF TYPE_ID(N'dbo.ImportTransferList') IS NULL
    CREATE TYPE dbo.ImportTransferList AS TABLE (
        TransferNumber  NVARCHAR(30)  NOT NULL,
        MaterialID      INT           NOT NULL,
        FromFactoryID   INT           NOT NULL,
        ToFactoryID     INT           NOT NULL,
        TransferStatus  NVARCHAR(10)  NOT NULL,
        ShippedDate     DATE          NULL,
        ReceivedDate    DATE          NULL,
        TransferQtyKg   DECIMAL(18,0) NOT NULL,
        ShippedQtyKg    DECIMAL(18,0) NOT NULL,
        ReceivedQtyKg   DECIMAL(18,0) NOT NULL,
        PostedQtyKg     DECIMAL(18,0) NOT NULL,
        ScrappedQtyKg   DECIMAL(18,0) NOT NULL,
        PRIMARY KEY (TransferNumber, MaterialID)
    );
GO
