-- ============================================================================
-- usp_System_Health — kiểm sức khỏe CSDL cho GET /api/v1/health (Q-002, Q-N02 (a): mọi câu SELECT đi qua SP).
-- Không tham số, chỉ đọc, trả MỘT dòng thô: DbName = tên DB đang kết nối, CompatibilityLevel = mức tương thích (G10: phải là 150).
-- Việc so với 150 làm ở ứng dụng (GetHealthService), không làm ở đây (G3). Không đọc dữ liệu nghiệp vụ; không cần transaction.
-- Không dùng EXECUTE AS: dòng sys.databases của chính DB đang kết nối luôn đọc được với login đã vào DB (cách cũ chạy bằng
-- câu SELECT trực tiếp với cùng login ứng dụng, chỉ có EXECUTE).
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_System_Health
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        SELECT DB_NAME() AS DbName,
               CAST(d.compatibility_level AS INT) AS CompatibilityLevel
        FROM sys.databases d
        WHERE d.database_id = DB_ID();
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
