-- ============================================================================
-- usp_TransferRequest_LoadSuggestionData — dữ liệu THÔ để đề xuất nguồn điều chuyển cho MỘT nguyên liệu ở mọi nhà máy tại ngày chốt
-- @SnapshotDate, chỉ đọc (F09, US-SUP-13; BR-60, BR-61, BR-62; plan TASK-TR mục 5).
-- SP KHÔNG tính lượng dư, lượng thiếu hay đề xuất (G3): chỉ chọn dòng đúng điều kiện và cộng đề nghị SENT. Dư theo BR-60, thiếu theo BR-61,
-- min(thiếu, dư) do server tính ở domain/transferSuggestion.ts.
-- DÙNG LẠI, KHÔNG CHÉP LẠI vị thế: tồn khả dụng, tiêu hao/ngày, ngưỡng hiệu lực của từng nhà máy lấy bằng usp_Position_LoadSnapshot
-- (@SnapshotDate, @MaterialID, @FactoryID = NULL, @OnlyUserID = NULL) và hàm domain `position` đã có (cùng một chỗ tính, G3; chép 15 tập
-- vào đây sẽ tạo hai nơi phải sửa cùng lúc). Hai SP chạy cùng @SnapshotDate nên số khớp nhau. Phạm vi nhà máy ALL do Service kiểm (BR-66, G5):
-- SP này không nhận @OnlyUserID vì đề xuất nguồn lộ tồn của nhà máy khác.
-- Trả 3 tập kết quả, THEO THỨ TỰ NÀY (repository đọc theo vị trí):
--   1 Pairs   : cặp (nhà máy, @MaterialID) đang theo dõi (IsTracked = 1, IsActive = 1), nhà máy và NL còn dùng, kèm SohQtyKg tại C
--               (NULL nếu không có dòng On Hand, BR-15c) — để domain lọc "cặp cho có số tồn ở C" (BR-60). Một dòng mỗi nhà máy.
--   2 SentOut : (FactoryID, SentQtyKg) = tổng kg đề nghị điều chuyển SENT ĐI TỪ cặp (FactoryID, @MaterialID) (trừ vào dư, BR-60).
--   3 SentIn  : (FactoryID, SentQtyKg) = tổng kg đề nghị điều chuyển SENT ĐẾN cặp (FactoryID, @MaterialID) (trừ vào gợi ý mua, BR-62).
-- Chỉ nhà máy có đề nghị SENT mới có dòng ở tập 2, 3 (không có dòng nghĩa là 0). Tổng SENT lấy mọi đề nghị đang gửi, không lọc theo ngày.
-- Không có nguyên liệu → 50404; thiếu tham số → 50400.
-- ============================================================================
CREATE OR ALTER PROCEDURE dbo.usp_TransferRequest_LoadSuggestionData
    @SnapshotDate DATE,
    @MaterialID   INT
AS
BEGIN
    SET NOCOUNT ON;
    BEGIN TRY
        IF @SnapshotDate IS NULL OR @MaterialID IS NULL
            THROW 50400, N'Thiếu ngày chốt hoặc nguyên liệu', 1;
        IF NOT EXISTS (SELECT 1 FROM dbo.dim_Material WHERE MaterialID = @MaterialID AND IsActive = 1)
            THROW 50404, N'Không có nguyên liệu này', 1;

        -- 1. Pairs
        SELECT fm.FactoryID, f.FactoryCode, f.FactoryName, fm.MaterialID, s.SohQtyKg
        FROM dbo.dim_Factory_Material fm
        JOIN dbo.dim_Factory  f ON f.FactoryID  = fm.FactoryID  AND f.IsActive = 1
        JOIN dbo.dim_Material m ON m.MaterialID = fm.MaterialID AND m.IsActive = 1
        LEFT JOIN dbo.fact_Inventory_SOH s
               ON s.SnapshotDate = @SnapshotDate AND s.FactoryID = fm.FactoryID AND s.MaterialID = fm.MaterialID
        WHERE fm.MaterialID = @MaterialID AND fm.IsTracked = 1 AND fm.IsActive = 1
        ORDER BY f.FactoryCode;

        -- 2. SentOut
        SELECT r.FromFactoryID AS FactoryID, SUM(r.RequestedQtyKg) AS SentQtyKg
        FROM dbo.fact_Transfer_Request r
        WHERE r.MaterialID = @MaterialID AND r.RequestStatus = N'SENT'
        GROUP BY r.FromFactoryID
        ORDER BY r.FromFactoryID;

        -- 3. SentIn
        SELECT r.ToFactoryID AS FactoryID, SUM(r.RequestedQtyKg) AS SentQtyKg
        FROM dbo.fact_Transfer_Request r
        WHERE r.MaterialID = @MaterialID AND r.RequestStatus = N'SENT'
        GROUP BY r.ToFactoryID
        ORDER BY r.ToFactoryID;
    END TRY
    BEGIN CATCH
        THROW;
    END CATCH
END;
GO
