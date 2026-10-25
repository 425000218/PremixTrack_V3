# M02 — `master-data` (F02 Danh mục, cấu hình)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** F02a (xem danh mục) đã có; F02b (sửa cấu hình, ngưỡng, thuộc tính, bật/tắt theo dõi) chưa. Nguồn: đặc tả 5.2.

## 1. Story và AC
F02a: không có story riêng, phục vụ US-ALL, ghi ở `AC-ADM-05.5` (đọc); F02b: SUP-02, SUP-09, ADM-05. AC: `AC-SUP-02.1 → .3`, `AC-SUP-09.1 → .3`, `AC-ADM-05.1 → .5`.

## 2. Flow
UF-13 (theo dõi cặp, ngưỡng, cấu hình chung).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Xem nhà máy, NL, NCC, cặp (`GET /factories`, `/materials`, `/materials/categories`, `/suppliers`, `/factory-materials`) | page, pageSize, sort, search, bộ lọc | SP chỉ đọc; cặp và nhà máy lọc theo phạm vi | 200 + meta; 403 `factoryId` ngoài phạm vi; 400 |
| Sửa thuộc tính NL `PROPOSED` (`PUT /materials/:id`) | PIC, DisplayDecimals 0–3 | Không có API đổi mã, tên, Category, Nhóm (AC-02.01) | 200; 400; 403; 404 |
| Sửa lead time NCC `PROPOSED` (`PUT /suppliers/:id`) | LeadTimeDays 0–365 | — | 200; 400; 403; 404 |
| Bật/tắt theo dõi cặp `PROPOSED` (`PUT /factory-materials/:id/tracking`) | isTracked, confirmDeactivate | Tắt mà còn PO Pending → cần `confirmDeactivate = true` (BR-52: hành vi `CONFIRMED`, tên tham số `PROPOSED`) | 200; 409 thiếu xác nhận; 403; 404 |
| Xem, sửa cấu hình chung `PROPOSED` (`GET/PUT /config/system`) | Các tham số `cfg_System` | Thứ tự ngưỡng BR-12; làm ngưỡng cặp sai → BR-12b | 200; 400; 409 kèm danh sách cặp (BR-12b); 403 |
| Ngưỡng theo cặp `PROPOSED` (`GET/PUT/DELETE /config/thresholds`) | Warning, Overstock, SafetyDays 0–365, DeliveryDays 1–365, DeliveryQtyKg > 0, Note | BR-12a ở `domain/`; cảnh báo mềm BR-12c | 200/204; 400; 403; 404 |

## 4. SP và migration
Đã có: `usp_Factory_List`, `usp_Material_List`, `usp_Material_ListCategories`, `usp_Supplier_List`, `usp_FactoryMaterial_List`. Chưa có: `usp_Material_UpdateAttributes`, `usp_Supplier_UpdateLeadTime`, `usp_FactoryMaterial_SetTracking`, `usp_Config_Get`, `usp_Config_Update`, `usp_Threshold_List`, `usp_Threshold_Upsert`, `usp_Threshold_Delete`. Migration: bốn cột `cfg_System` BR-49 → BR-51, BR-48 (đã có, `TransitAlertDays` migration 001); giá trị mặc định BR-49 → BR-51 chốt 60, 20, 30%; không thêm bảng mới.

## 5. Quyền và phạm vi nhà máy
Xem: `catalog.view` (API tra cứu mở cho mọi người đã đăng nhập, A5). Sửa: `material.edit`, `supplier.edit`, `system-config.edit` (ADMIN); `factory-material.edit`, `threshold.edit` (PLANNER; `threshold.edit` cả ADMIN) sau bước 5a. Cặp lọc theo nhà máy gán.

## 6. Danh sách (GV-08)
Nhà máy, NL (lọc Category, Nhóm), NCC, cặp theo dõi, ngưỡng theo cặp: phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm.

## 7. Audit
Sửa cấu hình, ngưỡng, thuộc tính NL/NCC, bật/tắt theo dõi (kèm giá trị cũ/mới). Tắt theo dõi có xác nhận hai bước ghi cả việc xác nhận.

## 8. Swagger
Hiện có 5 đường dẫn GET. Bước 9 thêm các đường dẫn ghi ở mục 3.

## 9. Test phải có
Domain: `catalogRules`, `systemConfigRules`, `thresholdRules` (hiện chưa có test: viết đáp án tính tay, G4). API: 403 từng mã quyền, 409 BR-52 và BR-12b. CSDL: `db/catalog.db.test.ts` (đã có), thêm SP ghi trong `withRollback`.

## 10. Phụ thuộc
`auth` (Guard). Dữ liệu: `import` ghi danh mục (BR-31: web chỉ sửa phần ERP không có). `position` đọc ngưỡng, cặp.
