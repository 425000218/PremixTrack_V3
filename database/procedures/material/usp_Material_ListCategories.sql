-- ============================================================================
-- usp_Material_ListCategories — các giá trị Category khác nhau của dim_Material, dùng làm ô lọc (BR-32; plan TASK-B03 E3).
-- Danh sách ngắn (vài chục giá trị), không phân trang. A5: mọi người đã đăng nhập.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_Material_ListCategories
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT DISTINCT m.Category
        FROM dbo.dim_Material m
        ORDER BY m.Category ASC;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
