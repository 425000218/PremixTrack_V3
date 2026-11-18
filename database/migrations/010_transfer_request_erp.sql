-- ============================================================================
-- Migration 010 — Đồng ý đề nghị điều chuyển để tạo TO trên ERP giả lập (F09, US-SUP-14; BR-67 → BR-70; TASK-tao-to bước T2) cho DB ĐÃ TẠO.
--   1) Cột dbo.fact_Transfer_Request.PlannedShipDate DATE NULL: ngày xuất dự kiến (BR-63, BR-69). Đề nghị đã có giữ NULL.
--   2) CK_Batch_Type nhận thêm N'ERP_API': lần ghi dòng TO khi Đồng ý thành công (BR-67, BR-70). Số CHECK giữ nguyên 76.
-- Giống cột PlannedShipDate và CK_Batch_Type của database/schema/PremixTrack_V3_Schema.sql (DB mới dựng từ schema đã có đủ).
-- Chạy lại được: chỉ thêm cột khi chưa có; chỉ tạo lại CHECK khi định nghĩa hiện tại chưa có ERP_API.
-- Chạy SAU migration 001 → 009, TRƯỚC các SP của bước T2 (SP đọc cột mới nên sẽ lỗi nếu cột chưa có).
-- Trước khi chạy: SAO LƯU DB. Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001 -b -I (G1).
--
-- Hoàn tác (CHỈ KHI CHƯA CÓ DÒNG ERP_API; đã có thì không quay CSDL, dùng cách tắt ERP_WRITE_SOURCE hoặc phục hồi bản sao lưu, plan mục 12):
--   1. Phục hồi 4 SP đã sửa về bản trước ở git, xóa 4 SP mới (lệnh ở docs/operations/local-development.md mục 25).
--   2. Chạy trong một transaction:
--      IF EXISTS (SELECT 1 FROM dbo.sys_Import_Batch WHERE BatchType = N'ERP_API') THROW 50409, N'Đã có lần ghi ERP_API, không hoàn tác được', 1;
--      ALTER TABLE dbo.sys_Import_Batch DROP CONSTRAINT CK_Batch_Type;
--      ALTER TABLE dbo.sys_Import_Batch WITH CHECK ADD CONSTRAINT CK_Batch_Type
--          CHECK (BatchType IN (N'MASTER', N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER', N'FORECAST'));
--      ALTER TABLE dbo.fact_Transfer_Request DROP COLUMN PlannedShipDate;
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    -- 1) Ngày xuất dự kiến của đề nghị.
    IF COL_LENGTH(N'dbo.fact_Transfer_Request', N'PlannedShipDate') IS NULL
        ALTER TABLE dbo.fact_Transfer_Request ADD PlannedShipDate DATE NULL;

    -- 2) Loại lần ghi ERP_API. WITH CHECK để ràng buộc vẫn được tin cậy sau khi tạo lại.
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
                   WHERE name = N'CK_Batch_Type'
                     AND parent_object_id = OBJECT_ID(N'dbo.sys_Import_Batch')
                     AND definition LIKE N'%ERP[_]API%')
    BEGIN
        IF EXISTS (SELECT 1 FROM sys.check_constraints
                   WHERE name = N'CK_Batch_Type' AND parent_object_id = OBJECT_ID(N'dbo.sys_Import_Batch'))
            ALTER TABLE dbo.sys_Import_Batch DROP CONSTRAINT CK_Batch_Type;

        ALTER TABLE dbo.sys_Import_Batch WITH CHECK ADD CONSTRAINT CK_Batch_Type
            CHECK (BatchType IN (N'MASTER', N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER', N'FORECAST', N'ERP_API'));
    END;

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 010: cột fact_Transfer_Request.PlannedShipDate và loại lần ghi ERP_API đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
