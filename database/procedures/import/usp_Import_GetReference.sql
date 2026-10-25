-- ============================================================================
-- usp_Import_GetReference — mã tra cứu để kiểm dòng file giao dịch và Forecast (F03b, BR-02, BR-21), chỉ đọc.
-- Trả BỐN tập kết quả thô (Service dựng bảng tra, hàm domain kiểm; SP không kiểm gì):
--   (1) nhà máy: FactoryID, FactoryCode, WarehouseCode   (2) nguyên liệu: MaterialID, MaterialCode, BagKg
--   (3) cặp Plant Items: FactoryID, MaterialID           (4) mã NCC: SupplierCode
-- Không lọc IsActive: dữ liệu giao dịch cũ vẫn tham chiếu được mã đã ngưng dùng (BR-31a giữ dữ liệu cũ).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Import_GetReference
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT f.FactoryID, f.FactoryCode, f.WarehouseCode FROM dbo.dim_Factory f;
        SELECT m.MaterialID, m.MaterialCode, m.BagKg FROM dbo.dim_Material m;
        SELECT fm.FactoryID, fm.MaterialID FROM dbo.dim_Factory_Material fm;
        SELECT s.SupplierCode FROM dbo.dim_Supplier s;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
