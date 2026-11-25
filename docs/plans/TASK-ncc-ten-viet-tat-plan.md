# TASK-ncc-ten-viet-tat — Tên viết tắt nhà cung cấp (Q-130)

Lập ngày 25/11/2026. Chủ dự án duyệt phương án A ngày 25/11/2026 (Q-130 `CONFIRMED`). Đóng băng code 27/11/2026 nên phạm vi gọn.

## Vấn đề và quyết định
Tên NCC dài tới 47 ký tự ("Công Ty TNHH …") bị cắt ở ô hẹp của Kế hoạch giao và Đề nghị mua. Thêm cột `dim_Supplier.ShortName` (sửa tay ở Danh mục, đúng mẫu lead time); giao diện hiện tên viết tắt, `title` là tên đầy đủ. Phương án B (giao diện tự cắt tiền tố) bị loại. Đây là thêm cột nên đi theo skill `change-database` (K3 vẫn giữ nguyên tên bảng, cột của FE).

## AC
`AC-ADM-05.6` (đặt, sửa, xóa; nhật ký; nạp Master, PO Pending không ghi đè), `AC-ADM-05.7` (400, 404, 403, 409), `AC-ADM-05.8` (cột, tìm, lọc, sắp xếp, hộp thoại), `AC-SUP-06.16` (Kế hoạch giao, thẻ Lịch NCC giao, Excel), `AC-SUP-07.11` (Đề nghị mua, Excel). Truy vết ở `docs/chuyen-giao/TRUY-VET-AC.md`.

## Thứ tự làm (SP → API → giao diện)
1. **CSDL**: migration `012_supplier_short_name.sql` (cột `NVARCHAR(30) NULL`, `CK_dim_Supplier_ShortName`, chỉ mục duy nhất có lọc `UX_dim_Supplier_ShortName`; chạy lại được). Sửa schema, ERD, `baseline.json` (cột 263 → 264, CHECK 76 → 77, UNIQUE 20 → 21). SP mới `usp_Supplier_UpdateShortName` theo mẫu `usp_Supplier_UpdateLeadTime`: cắt khoảng trắng, rỗng → NULL, > 30 → 50400, không có NCC → 50404, trùng NCC khác (không phân biệt hoa thường) → 50409 trước khi chạm chỉ mục, nhật ký `supplier.update` theo BR-53. SP đọc thêm `SupplierShortName`: `usp_DeliveryPlan_GetWeek`, `usp_DeliveryPlan_PoOptions`, `usp_PurchaseRequest_List`, `usp_PurchaseRequest_GetForExport`, `usp_Position_LoadSnapshot` (tập 11, NCC điền sẵn của gợi ý). `usp_Supplier_List` thêm `ShortName`, tìm, `@MissingShortName`, sắp xếp `shortName`. `usp_Import_MasterData` và `usp_Import_PoPending` không đụng cột (kiểm bằng test tĩnh).
2. **Server** (module `master-data`): `PATCH /suppliers/:id/short-name` (quyền `supplier.edit`, service riêng `UpdateSupplierShortNameService`, domain `checkShortName`, DTO class-validator); `GET /suppliers` thêm `shortName`, lọc `missingShortName`. Kế hoạch giao, Đề nghị mua, gợi ý trả `supplierShortName`; Excel Đề nghị mua thêm cột "NCC (viết tắt)" sau cột "NCC". Không thêm công thức nghiệp vụ (G3).
3. **Client**: `ui/SupplierLabel.tsx` (+ hàm thuần `ui/supplierNames.ts` để test không nạp React); Danh mục NCC (cột, lọc, hộp thoại "Sửa NCC" có bộ đếm 30 ký tự); áp ở `WeekView`, `TripDialog`, `AddLineDialog`, `SnapshotDialog`, `DeliveryPlanPage`, `RequestListTab`, `SuggestionsTab`, `DetailPanels`, `DeliveryScheduleCard`; Excel kế hoạch giao thêm cột. VI và EN đủ.

## Quyết định nhỏ
- Một endpoint `PATCH` riêng thay vì nhét vào `PUT /suppliers/:id`: mỗi use case một service (DEC-18), body thiếu trường không xóa nhầm lead time. Hộp thoại gộp "Sửa NCC" gọi tên viết tắt trước (có thể 409), rồi lead time (đã kiểm ở client và server).
- Ảnh chụp lịch gửi NCC (`snapshotCanvas`) vẫn ghi tên đầy đủ vì gửi cho chính NCC; chỉ ô chọn NCC trong hộp thoại dùng tên viết tắt.
- Khung chi tiết (Đề nghị mua, hộp thoại chuyến) hiện "tên đầy đủ (tên viết tắt)" vì còn chỗ.
- Hợp đồng test cũ: `transferRequestErpSqlContract` bỏ số cứng 263 cột, 76 CHECK thành mức sàn (migration 012 thêm 1 cột, 1 CHECK).

## Ngoài phạm vi (sau ngày nộp)
Báo cáo R1, R2, R5; chi tiết cặp ở Vị thế (PO Lines); `PoTrackingTab`, `SupplierReceiptsTab`, `InboundScheduleTab`.

## Chạy SQL (chờ chủ dự án duyệt)
Xem `docs/operations/local-development.md` mục 28.
