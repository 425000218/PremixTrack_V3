# TASK-B03 — Bước 3 (F02a): danh mục chỉ xem

Ngày: 17/10/2026 · Nhánh `feat/b03-danh-muc` → PR vào `dev` · Nguồn: kế hoạch mục 4 bước 3; đặc tả 3.3 (A5), 5.2, 8.2 (`dim_*`), 9, E.2 dòng F02; `FEATURE-02-master-data.md`; `domain/roles-permissions.md` (`catalog.view`); bản FE `ListMaterialsService`, `ListSuppliersService`, `ListFactoryMaterialsService` (chỉ đọc).

## 1. Phạm vi
- Trong:
  - 4 danh sách chỉ xem: Nhà máy (`GET /factories`, đã có từ bước 2, chỉ mở rộng), Nguyên liệu (`GET /materials`), Nhà cung cấp (`GET /suppliers`), Cặp theo dõi (`GET /factory-materials`).
  - Mỗi danh sách: phân trang Tất cả/50/20/10, sắp xếp, lọc, tìm ở API và giao diện (GV-08).
  - Ô chọn Category: `GET /materials/categories`.
  - Màn hình "Danh mục" (`/catalog`) có 4 tab, dùng `ui/DataTable.tsx`.
- Ngoài phạm vi:
  - Bước 9: sửa PIC, số lẻ, lead time, bật/tắt cặp, ngưỡng theo cặp, cấu hình chung (các tab đó chưa có).
  - Bước 4: nạp Master Data. Bước 12: tab "Nhu cầu sửa tay".
- Non-goals (2.3): không thêm, sửa, xóa mã, tên, Category, Nhóm trên web (BR-31, AC-02.01).

## 2. Quyết định
| # | Quyết định | Ai chốt |
|---|---|---|
| E1 | Làm song song: chủ dự án tạo DB, chạy SP bước 1–2 và `test:db` theo `docs/operations/local-development.md` mục 3–5 trong lúc agent code bước 3. SP cũ có lỗi thì sửa qua PR riêng trước. PR bước 3 merge sau khi `test:db` xanh | Chủ dự án, 17/10/2026 |
| E2 | Tài khoản phạm vi `ASSIGNED` thấy **toàn bộ** NL và NCC như bản FE: hai danh mục này không gắn nhà máy. Phạm vi nhà máy chỉ áp vào Nhà máy và Cặp theo dõi | Chủ dự án, 17/10/2026 |
| E3 | Ô lọc Category lấy từ API riêng `GET /materials/categories` (`usp_Material_ListCategories`, giá trị khác nhau, sắp xếp) | Chủ dự án, 17/10/2026 |
| E4 | Thử giao diện bằng server tạm có repository giả, xong thì xóa (như bước 2). Không thêm seed danh mục | Chủ dự án, 17/10/2026 |
| E5 (agent) | Route theo FE: `/materials`, `/suppliers`, `/factory-materials`. A5: mọi người đã đăng nhập, không cần mã quyền | Agent |
| E6 (agent) | `GET /factory-materials?factoryId=` ngoài phạm vi → 403 (như FE). Không truyền `factoryId` thì tự lọc theo NM được gán (`@OnlyUserID`, cùng mẫu `usp_Factory_List`) | Agent |
| E7 (agent) | Cặp theo dõi mặc định hiện cả cặp đã tắt (`IsTracked = 0`) và cặp ngưng theo Master (`IsActive = 0`), có cột trạng thái và ô lọc | Agent |
| E8 (agent) | `GET /factories` chỉ thêm cột sắp xếp `warehouseCode`, `plantType`, `isActive`; giữ nguyên tham số cũ | Agent |
| E9 (agent) | Tìm kiếm: NM theo mã, mã kho, tên; NL theo mã, tên; NCC theo mã, tên, Vendor Group, quốc gia; cặp theo mã NM, mã NL, tên NL | Agent |

## 3. Thành phần
- SQL: `procedures/factory/usp_Factory_List.sql` (thêm cột sắp xếp); `procedures/material/usp_Material_List.sql`, `usp_Material_ListCategories.sql`; `procedures/supplier/usp_Supplier_List.sql`; `procedures/factory-material/usp_FactoryMaterial_List.sql`.
- Server `modules/master-data/`: `ports.ts` (thêm `CatalogRepository`), `repositories/sql-catalog.repository.ts`, 4 service, `controllers/{materials,suppliers,factory-materials}.controller.ts`, `dto/catalog.dto.ts`.
- Client: `catalog/CatalogPage.tsx` (4 tab), `catalog/catalogApi.ts`; menu "Danh mục" theo `catalog.view`; route `/catalog`.
- Test: unit service; e2e `tests/e2e/catalog.e2e.test.ts`; db `tests/db/catalog.db.test.ts` (trong transaction rồi hoàn tác).

## 4. Rủi ro
- Chưa có DB trên máy agent: 4 SP mới và thay đổi của `usp_Factory_List` chưa được SQL Server kiểm (`NOT_RUN` tới khi chủ dự án chạy).
- Danh mục rỗng tới bước 4: màn hình hiện trạng thái trống kèm gợi ý "nạp Master Data".

## 5. Tài liệu theo 6 bước

**User Story**
- US-02a.1 Là người lập kế hoạch, tôi muốn xem danh sách nguyên liệu, lọc theo Category và Nhóm, tìm theo mã hoặc tên để tra nhanh quy cách, số lẻ hiển thị, người phụ trách.
- US-02a.2 Là người lập kế hoạch, tôi muốn xem nhà cung cấp kèm loại (trong nước / nhập khẩu) và lead time để biết NCC nào cần đặt sớm.
- US-02a.3 Là người dùng nhà máy, tôi muốn chỉ thấy nhà máy và cặp NM–NL của nhà máy mình để không lẫn dữ liệu nơi khác.
- US-02a.4 Là người dùng bất kỳ đã đăng nhập, tôi muốn các ô chọn NM, NL, NCC ở màn hình khác dùng chung API tra cứu, kể cả khi vai trò của tôi không có màn hình Danh mục (A5).

**AC (Given-When-Then)**
| Mã | Given | When | Then |
|---|---|---|---|
| AC-02a.F1 | Đã đăng nhập | `GET /factories` kèm page, pageSize, sort, order, search, region, isActive | 200 kèm `meta`; FACTORY chỉ thấy NM được gán |
| AC-02a.M1 | Đã đăng nhập | `GET /materials` kèm phân trang, sort (`materialCode`, `materialName`, `category`, `materialGroup`, `isActive`), search, `category`, `materialGroup`, `isActive` | 200 kèm `meta`; dòng có mã, tên, Category, Nhóm, quy cách, Bao (kg), loại hàng, PIC, số lẻ, trạng thái |
| AC-02a.M2 | — | `materialGroup` lạ, `pageSize=15`, `sort` lạ | 400 |
| AC-02a.M3 | Đã đăng nhập | `GET /materials/categories` | 200, mảng Category khác nhau đã sắp xếp |
| AC-02a.S1 | Đã đăng nhập | `GET /suppliers` kèm phân trang, sort (`supplierCode`, `supplierName`, `supplierType`, `leadTimeDays`, `isActive`), search, `supplierType`, `isActive` | 200 kèm `meta`; dòng có mã, tên, Vendor Group, quốc gia, loại, lead time, trạng thái |
| AC-02a.P1 | FACTORY gán NM 2, 5 | `GET /factory-materials` | Chỉ có cặp của NM 2, 5 |
| AC-02a.P2 | FACTORY gán NM 2, 5 | `GET /factory-materials?factoryId=3` | 403 |
| AC-02a.P3 | Đã đăng nhập | `GET /factory-materials` kèm phân trang, sort (`factoryCode`, `materialCode`, `materialName`, `category`, `isTracked`), search, `factoryId`, `category`, `materialGroup`, `isTracked`, `isActive` | 200 kèm `meta` |
| AC-02a.A1 | Không có token | Gọi các API trên | 401 |
| AC-02a.A2 | Vai trò không có `catalog.view` | Gọi các API trên | 200 (A5). Giao diện: không có menu "Danh mục"; mở thẳng `/catalog` → "Không có quyền", không gọi API |
| AC-02.01 | — | Xem Swagger | Danh mục chỉ có GET; không có route đổi mã, tên, Category, Nhóm của NL |
| AC-02a.UI | Có `catalog.view` | Mở "Danh mục" | 4 tab, mỗi tab dùng bảng chung (phân trang, sắp xếp, tìm, lọc); có trạng thái đang tải, trống (gợi ý nạp Master Data), lỗi kèm nút thử lại |
| AC-02a.DB | Có DB | `npm run test:db` | 4 SP mới trả đúng cột, tổng, trang, lọc; cặp lọc theo `@OnlyUserID`; chạy trong `withRollback` |

**I-P-O** (đặc tả 5.2, phần chỉ xem)
- Input: query chung `page`, `pageSize`, `sort`, `order`, `search` + bộ lọc riêng (mục AC); token.
- Processing: Guard đăng nhập → DTO kiểm tham số → service đọc phạm vi nhà máy (`factoryScope`, `canAccessFactory`) → repository gọi `usp_*_List` (2 tập kết quả: tổng, trang).
- Output: `{ success, data: [...], meta: { page, pageSize, totalItems, totalPages } }`; 400 / 401 / 403.

**User Flow**: người dùng có `catalog.view` mở menu "Danh mục" → tab mặc định "Nhà máy" → đổi tab (giữ trên URL `?tab=`) → tìm, lọc, sắp xếp, đổi số dòng mỗi trang → bảng gọi lại API. Danh mục rỗng → "Chưa có dữ liệu, hãy nạp Master Data".
