-- ============================================================================
-- dbo.ImportPoReceiptList — các dòng phiếu nhận (POR) của file PO receipt (TVP, F03b). NCC tham chiếu bằng mã.
-- ============================================================================
IF TYPE_ID(N'dbo.ImportPoReceiptList') IS NULL
    CREATE TYPE dbo.ImportPoReceiptList AS TABLE (
        ReceiptNumber  NVARCHAR(30)  NOT NULL,
        PONumber       NVARCHAR(30)  NOT NULL,
        PAGNumber      NVARCHAR(30)  NULL,
        FactoryID      INT           NOT NULL,
        SupplierCode   NVARCHAR(20)  NOT NULL,
        MaterialID     INT           NOT NULL,
        InventoryDate  DATE          NOT NULL,
        ReceivedQtyKg  DECIMAL(18,0) NOT NULL,
        PRIMARY KEY (ReceiptNumber, MaterialID)
    );
GO
