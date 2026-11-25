-- ============================================================================
-- Migration 012 — tên viết tắt nhà cung cấp dim_Supplier.ShortName (Q-130, chủ dự án duyệt 25/11/2026; AC-ADM-05.6) cho DB ĐÃ TẠO.
--   1) Cột ShortName NVARCHAR(30) NULL (NULL = chưa có tên viết tắt; giao diện hiện tên đầy đủ).
--   2) CHECK CK_dim_Supplier_ShortName: có giá trị thì không rỗng sau khi cắt khoảng trắng.
--   3) Chỉ mục duy nhất có lọc UX_dim_Supplier_ShortName: hai NCC không trùng tên viết tắt (NULL không tính).
-- Tên bảng, cột của FE giữ nguyên (K3): chỉ THÊM một cột. Dữ liệu cũ không đổi (mọi NCC có ShortName = NULL), nên CHECK và chỉ mục
-- tạo được ngay. Nạp Master / PO Pending không ghi cột này (như LeadTimeDays, BR-31). Sửa qua usp_Supplier_UpdateShortName.
-- Chạy lại được: lần hai không đổi gì. Chạy SAU migration 001 → 011. Trước khi chạy: SAO LƯU DB — xem docs/operations/local-development.md.
-- Chỉ chạy khi chủ dự án duyệt, bằng sqlcmd -f 65001 -b (G1).
--
-- Hoàn tác (trong một transaction, chỉ khi chưa có SP/code dùng cột):
--   DROP INDEX UX_dim_Supplier_ShortName ON dbo.dim_Supplier;
--   ALTER TABLE dbo.dim_Supplier DROP CONSTRAINT CK_dim_Supplier_ShortName;
--   ALTER TABLE dbo.dim_Supplier DROP COLUMN ShortName;
-- ============================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;   -- bắt buộc cho chỉ mục duy nhất có điều kiện
SET ANSI_NULLS ON;
USE PremixTrack_V3;
GO

BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH(N'dbo.dim_Supplier', N'ShortName') IS NULL
        ALTER TABLE dbo.dim_Supplier ADD ShortName NVARCHAR(30) NULL;

    -- Dùng SQL động: tên cột phân giải lúc biên dịch lô, khi cột mới chưa có (Msg 207).
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
                   WHERE name = N'CK_dim_Supplier_ShortName' AND parent_object_id = OBJECT_ID(N'dbo.dim_Supplier'))
        EXEC (N'ALTER TABLE dbo.dim_Supplier WITH CHECK ADD CONSTRAINT CK_dim_Supplier_ShortName
                CHECK (ShortName IS NULL OR LEN(LTRIM(RTRIM(ShortName))) > 0)');

    IF NOT EXISTS (SELECT 1 FROM sys.indexes
                   WHERE name = N'UX_dim_Supplier_ShortName' AND object_id = OBJECT_ID(N'dbo.dim_Supplier'))
        EXEC (N'CREATE UNIQUE NONCLUSTERED INDEX UX_dim_Supplier_ShortName ON dbo.dim_Supplier (ShortName) WHERE ShortName IS NOT NULL');

    COMMIT TRANSACTION;
    PRINT N'>>> Migration 012: cột dim_Supplier.ShortName, CK_dim_Supplier_ShortName và UX_dim_Supplier_ShortName đã có.';
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
