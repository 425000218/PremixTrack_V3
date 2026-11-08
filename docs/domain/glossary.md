# Thuật ngữ

| Thuật ngữ | Nghĩa trong dự án | Tên trong code, CSDL |
|---|---|---|
| Nhà máy | Đơn vị sản xuất. 6 nhà máy trong phạm vi | `Factory`, `dim_Factory.FactoryCode` |
| Warehouse | Mã kho trong file D365. Trùng mã nhà máy, trừ PBD có warehouse PBQ. Bộ nạp tra nhà máy theo mã này | `WarehouseCode` |
| Nguyên liệu (NL) | Mã hàng D365, kiểu chuỗi (giữ số 0 đầu, có mã 4 ký tự) | `Material`, `MaterialCode` |
| Nhóm nguyên liệu | Hai cách phân nhóm (BR-32): Category (Vitamin, Khoáng vi lượng, Enzyme...) và Nhóm (Premix, Ngoài premix) | `Category`, `MaterialGroup` |
| PIC | Người phụ trách nguyên liệu | `PIC` |
| NCC | Nhà cung cấp | `Supplier` |
| Ngày chốt (C) | Ngày mà dữ liệu snapshot bao phủ; mọi phép tính lấy tham số này, không dùng ngày hiện tại của máy | `SnapshotDate` |
| Snapshot | Bộ dữ liệu của một ngày chốt (file Combined_Position) | |
| SOH | Stock on hand: tồn kho thực tế tại ngày chốt | `SohQtyKg` |
| Chặn tồn | Lượng hàng đang bị giữ (chờ kiểm nghiệm...), trừ khỏi tồn khả dụng | `fact_Inventory_Block`, `BlockedQtyKg` |
| Tồn khả dụng | SOH trừ chặn tồn hiệu lực tại C (BR-03) | `AvailableKg` (chỉ tính, không lưu) |
| Dự báo tháng | Lượng dự kiến dùng cả tháng (sheet Usages); có nhiều version | `fact_Demand_Forecast`, `VersionDate` |
| Tiêu hao | Lượng thực dùng cho sản xuất: cột Wip Issue (lũy kế từ đầu tháng) của Inventory Movement Report; số từng ngày tính ở Domain (BR-15a) | `fact_Inventory_Movement`, `WipIssueQtyKg` |
| MTD | Month to date: lũy kế từ ngày 1 đến ngày chốt | |
| Ngày chạy máy | Ngày có tiêu hao lớn hơn 0 | `ActiveDays` |
| DOI | Days of inventory: số ngày tồn kho (BR-09) | chỉ tính |
| Ngày hết hàng | C + DOI | `StockoutDate` (chỉ tính) |
| Mức cảnh báo | CRITICAL, WARNING, BALANCED, OVERSTOCK; trạng thái đặc biệt NO_DEMAND (BR-10, BR-11) | `AlertLevel` |
| PO | Đơn mua hàng D365 | `PONumber` |
| PO pending (nhãn "PO chưa giao") | Tổng còn lại (`RemainingQtyKg`) mọi dòng PO Pending, kể cả PAG, của bản PO Pending ở ngày chốt; không phải hàng đang đi đường (đó là "Đi đường" từ TO, BR-20). Chủ dự án chốt đổi tên 08/11/2026 | `fact_PO_Pending.RemainingQtyKg` |
| PAG | Hợp đồng khung (purchase agreement) của D365; cột "Purchase order/PAG" có thể chứa loại số này (Q-012) | |
| POR | Product receipt: phiếu nhận hàng từ NCC (file `POR.xlsx`) | `fact_PO_Receipt` |
| TO | Transfer order: điều chuyển nội bộ giữa các kho (file `TO_inquiry.xlsx`) | `fact_Internal_Transfer` |
| Hàng đang đi đường | TO đã xuất mà chưa nhận tại C (BR-20) | `InTransitKg` (chỉ tính) |
| Lần nạp | Một lần tải file lên; mọi dòng dữ liệu nạp đều trỏ về lần nạp | `sys_Import_Batch`, `BatchID` |
| Kế hoạch giao | Lượng dự kiến NCC giao theo ngày | `fact_Delivery_Plan` |
| Đề nghị mua | Đề xuất số lượng cần mua gửi bộ phận mua hàng | `fact_Purchase_Request` |

## Nhà máy `CONFIRMED`
Bản thật: DBD, DDN, DVM, DHG, DBQ, PBD; warehouse trùng mã, riêng PBD là PBQ. Danh sách và vùng (SOUTH, CENTRAL, NORTH…) lấy từ sheet Plants của Master Data (BR-02, BR-31). Bộ mock dùng mã ảo DN, BD, VL2, HG, BD1, BD2.

## 10 nguyên liệu dùng thử với dữ liệu thật `CONFIRMED` (mã và tên chỉ là mẫu; danh mục chính thức lấy từ Master Data)
3205010 L-ARGININE; 4602040 CALCIUM FORMATE; 1703010 DEXTROSE; 6101150 LIME FINE Ca; 3813200 HALQUINOL; 3015020 CHOLIN CHLORID; 2302010 MONO CALCIUM PHOSPHATE; 2302020 DICALCIUM PHOSPHATE; 3207020 L-ISOLEUCIN; 2403150 JELUVET.

## Đơn vị và số `CONFIRMED`
- Mọi lượng lưu bằng kg, số nguyên `DECIMAL(18,0)` (BR-01a); tên cột kết thúc bằng `QtyKg`.
- Ngày trong file Excel thường là số kiểu Excel (ví dụ 46290 = 25/09/2026), bộ nạp phải đổi.
- Số lẻ hiển thị theo `dim_Material.DisplayDecimals` (chỉ ảnh hưởng hiển thị).

## Thuật ngữ của nguồn 5 file ERP (DEC-10, 08/10/2026)

| Thuật ngữ | Nghĩa | Tên trong code, CSDL |
|---|---|---|
| Master Data | File danh mục ERP: Plants, Items, Plant Items, Vendors, Vendor Items | nạp loại `MASTER` |
| Plant Items | Danh sách cặp nhà máy–NL được theo dõi | `dim_Factory_Material` (DM-09) |
| Category | Phân loại NL: Vitamin, Khoáng vi lượng, Enzyme, Phụ gia vi lượng, Khoáng đa lượng | `Category` |
| Nhóm | Premix hoặc Ngoài premix | `MaterialGroup` |
| Hàng xá, hàng bao | Bao (kg) rỗng = hàng xá (cân xe, số lẻ); có giá trị = hàng bao, số lượng là bội số bao | `BagKg` |
| Cut-off | Ngày trong tên file "Cut off 06h D"; số liệu là cuối ngày D−1 = ngày chốt C | `CutoffDate`, `SnapshotDate` |
| Inventory Movement | Báo cáo nhập xuất tồn **lũy kế từ đầu tháng**: Begin, Receive, Wip Issue (tiêu hao), Transfer In/Out, Adjust, Closed | `fact_Inventory_Movement` (DM-10) |
| Wip Issue | Lượng xuất cho sản xuất = tiêu hao | |
| SUB INV | Kho phụ trong On Hand: RAW (tồn kho) hoặc TRANSIT (hàng đang chuyển, gắn với kho xuất) | |
| Kiểm tra chất lượng dữ liệu | Các phép kiểm chéo giữa các file (BR-15d), ghi cảnh báo, không chặn nạp | `sys_Data_Quality_Issue` (DM-15) |
