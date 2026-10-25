-- ============================================================================
-- dbo.ImportPoPendingList — các dòng PO / PAG còn mở của file PO Pending (TVP, F03b).
-- NCC tham chiếu bằng mã (SupplierCode): NCC mới được tạo cùng lần gọi từ dbo.ImportNewSupplierList.
-- Không có PRIMARY KEY vì khóa của bảng đích có DeliveryDate nullable; trùng khóa do UQ_POP_Key báo.
-- ============================================================================
IF TYPE_ID(N'dbo.ImportPoPendingList') IS NULL
    CREATE TYPE dbo.ImportPoPendingList AS TABLE (
        FactoryID       INT            NOT NULL,
        SupplierCode    NVARCHAR(20)   NOT NULL,
        DocType         NVARCHAR(3)    NOT NULL,
        PONumber        NVARCHAR(30)   NOT NULL,
        MaterialID      INT            NOT NULL,
        OrderedQtyKg    DECIMAL(18,0)  NOT NULL,
        ReceivedQtyKg   DECIMAL(18,0)  NOT NULL,
        RemainingQtyKg  DECIMAL(18,0)  NOT NULL,
        DeliveryDate    DATE           NULL,
        LineStatus      NVARCHAR(20)   NULL,
        PONote          NVARCHAR(1000) NULL
    );
GO
