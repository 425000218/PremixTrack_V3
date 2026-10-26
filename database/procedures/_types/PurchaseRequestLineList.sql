-- ============================================================================
-- dbo.PurchaseRequestLineList — các dòng đề nghị mua cần tạo (TVP cho usp_PurchaseRequest_Create, F08).
-- Seq là thứ tự dòng người dùng gửi (từ 1): SP đánh mã theo Seq và báo lỗi theo "dòng Seq". SupplierID, NeedByDate có thể rỗng.
-- CREATE TYPE không có dạng CREATE OR ALTER: chỉ tạo khi chưa có, để chạy lại script được.
-- ============================================================================
IF TYPE_ID(N'dbo.PurchaseRequestLineList') IS NULL
    CREATE TYPE dbo.PurchaseRequestLineList AS TABLE (
        Seq             INT           NOT NULL PRIMARY KEY,
        FactoryID       INT           NOT NULL,
        MaterialID      INT           NOT NULL,
        SupplierID      INT           NULL,
        RequestedQtyKg  DECIMAL(18,0) NOT NULL,
        NeedByDate      DATE          NULL
    );
GO
