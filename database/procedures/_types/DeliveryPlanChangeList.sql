-- ============================================================================
-- dbo.DeliveryPlanChangeList — các thay đổi của lưới kế hoạch giao tuần (TVP cho usp_DeliveryPlan_SaveWeek, F07).
-- Service tính thay đổi tối thiểu bằng domain planChanges (so lưới mới với dòng đang có), SP chỉ áp dụng:
--   Op = 'I' thêm dòng ngày: cần PlanDate, FactoryID, MaterialID, SupplierID, PlannedQtyKg (PONumber, Note tùy chọn);
--   Op = 'U' sửa lượng và ghi chú của dòng PlanID (đổi NM, NL, NCC, PO = xóa rồi thêm);
--   Op = 'D' xóa dòng PlanID.
-- Seq là thứ tự thay đổi (từ 1), dùng để báo lỗi theo "thay đổi Seq".
-- CREATE TYPE không có dạng CREATE OR ALTER: chỉ tạo khi chưa có, để chạy lại script được.
-- ============================================================================
IF TYPE_ID(N'dbo.DeliveryPlanChangeList') IS NULL
    CREATE TYPE dbo.DeliveryPlanChangeList AS TABLE (
        Seq           INT           NOT NULL PRIMARY KEY,
        Op            CHAR(1)       NOT NULL,
        PlanID        BIGINT        NULL,
        PlanDate      DATE          NULL,
        FactoryID     INT           NULL,
        MaterialID    INT           NULL,
        SupplierID    INT           NULL,
        PONumber      NVARCHAR(30)  NULL,
        PlannedQtyKg  DECIMAL(18,0) NULL,
        Note          NVARCHAR(250) NULL
    );
GO
