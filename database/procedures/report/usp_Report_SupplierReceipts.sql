-- ============================================================================
-- usp_Report_SupplierReceipts — báo cáo R2 "Nhập theo NCC": từng phiếu nhận trong khoảng ngày, chỉ đọc (M15 mục 4, BR-77, US-RPT-02).
-- MỘT tập kết quả: mỗi dòng là một dòng phiếu nhận (ReceiptNumber, MaterialID) của fact_PO_Receipt có InventoryDate trong [@From, @To]
-- (cả hai đầu đều tính). Dữ liệu thô: domain (server/src/modules/reports/domain) gom kỳ tuần, tháng, cộng kg, đếm phiếu, nhóm "Khác" (G3).
-- Lọc: nhà máy, nguyên liệu, NCC. Tìm: mã và tên NCC, mã và tên nguyên liệu (thoát % _ [ như usp_Transfer_List).
-- Phạm vi nhà máy (BR-75): @OnlyUserID khác NULL → chỉ phiếu của nhà máy gán cho tài khoản đó (mẫu usp_Transfer_List);
-- lớp Service quyết định có truyền @OnlyUserID và đã kiểm @FactoryID ngoài phạm vi (403) trước khi gọi.
-- Chỉ đọc nên không mở transaction. Không dùng ngày hệ thống: khoảng ngày do app truyền (G9). Giới hạn độ dài khoảng (92 / 366 ngày) ở app (BR-74).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Report_SupplierReceipts
    @From        DATE          = NULL,
    @To          DATE          = NULL,
    @FactoryID   INT           = NULL,
    @MaterialID  INT           = NULL,
    @SupplierID  INT           = NULL,
    @Search      NVARCHAR(100) = NULL,
    @OnlyUserID  INT           = NULL
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @From IS NULL OR @To IS NULL OR @From > @To
            THROW 50400, N'Khoảng ngày báo cáo không hợp lệ.', 1;

        DECLARE @Pattern NVARCHAR(400) = NULL;
        IF @Search IS NOT NULL AND LEN(@Search) > 0
            SET @Pattern = N'%' + REPLACE(REPLACE(REPLACE(REPLACE(@Search, N'\', N'\\'), N'%', N'\%'), N'_', N'\_'), N'[', N'\[') + N'%';

        SELECT r.ReceiptID, r.ReceiptNumber, r.PONumber, r.InventoryDate,
               r.FactoryID,  f.FactoryCode,  f.FactoryName,
               r.SupplierID, s.SupplierCode, s.SupplierName,
               r.MaterialID, m.MaterialCode, m.MaterialName,
               r.ReceivedQtyKg
        FROM dbo.fact_PO_Receipt r
        JOIN dbo.dim_Factory  f ON f.FactoryID  = r.FactoryID
        JOIN dbo.dim_Supplier s ON s.SupplierID = r.SupplierID
        JOIN dbo.dim_Material m ON m.MaterialID = r.MaterialID
        WHERE r.InventoryDate >= @From
          AND r.InventoryDate <= @To
          AND (@FactoryID  IS NULL OR r.FactoryID  = @FactoryID)
          AND (@MaterialID IS NULL OR r.MaterialID = @MaterialID)
          AND (@SupplierID IS NULL OR r.SupplierID = @SupplierID)
          AND (@OnlyUserID IS NULL OR EXISTS (
                SELECT 1 FROM dbo.sys_User_Factory uf
                WHERE uf.UserID = @OnlyUserID AND uf.FactoryID = r.FactoryID))
          AND (@Pattern IS NULL
               OR s.SupplierCode LIKE @Pattern ESCAPE N'\'
               OR s.SupplierName LIKE @Pattern ESCAPE N'\'
               OR m.MaterialCode LIKE @Pattern ESCAPE N'\'
               OR m.MaterialName LIKE @Pattern ESCAPE N'\')
        ORDER BY r.InventoryDate ASC, s.SupplierCode ASC, f.FactoryCode ASC, m.MaterialCode ASC, r.ReceiptNumber ASC, r.ReceiptID ASC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
