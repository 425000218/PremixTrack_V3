# User Flow — PremixTrack V3 (bước 4 của quy trình 6 bước)

Phiên bản: 1.0 · Ngày: 26/10/2026 (WP4). **Đã duyệt ngày 26/10/2026 (chủ dự án).** · Mẫu theo PDF "6 bước": hình oval = Start/End, hình chữ nhật = màn hình hoặc tác vụ, hình thoi = Decision, mũi tên = hướng đi; mỗi flow có điểm rẽ nhánh và vòng lặp lỗi. Sơ đồ là Mermaid (`flowchart TD`), dán được vào bất kỳ trình xem Mermaid.

Quy tắc nghiệp vụ chỉ dẫn mã `BR-xx` (nội dung ở `docs/domain/business-rules.md`), không chép lại. Story và AC: `docs/chuyen-giao/USER-STORIES.md`. Mã flow `UF-nn` (User Flow n); `UF-01 → UF-05` nằm ở đặc tả mục 6 (không chép sang đây), `UF-06 → UF-13` viết ở file này.

## 1. Chỉ mục: flow ↔ story ↔ trạng thái

**Quy tắc:** mỗi story có chuỗi thao tác nhiều bước hoặc rẽ nhánh phải trỏ tới ít nhất một flow. Story chỉ đọc hoặc một thao tác đơn không cần flow riêng (cột "Lý do").

| Flow | Tên | Story | Nguồn | Module chưa code? |
|---|---|---|---|---|
| UF-01 | Đăng nhập | ALL-01 | đặc tả 6.2 | Đã có |
| UF-02 | Nạp bộ 5 file ngày chốt | SUP-04 (kèm UF-11b) | đặc tả 6.3 | Chưa (bước 5) |
| UF-03 | Lập kế hoạch giao tuần, nút "Đề xuất" | SUP-05, SUP-06, LOC-01, VIE-03 | đặc tả 6.7 | Lưới tuần, lưu, 409: đã có (bước 10); nút "Đề xuất": đã có (bước 13, 27/10/2026) |
| UF-04 | Khóa và mở khóa hàng | LOC-02, VIE-03 | đặc tả 6.8 | Đã có (bước 8) |
| UF-05 | Theo dõi điều chuyển TO | LOC-04, VIE-03 | đặc tả 6.9 | Đã có |
| UF-06 | Nạp Master Data | SUP-01 | file này, mục 2 | Đã có |
| UF-07 | Nạp Forecast | SUP-03 | mục 3 | Chưa (bước 5) |
| UF-08 | Đề nghị mua | SUP-07 | mục 4 | Đã có (bước 11) |
| UF-09 | Vị thế → chi tiết cặp → sửa nhu cầu | POS-01, LOC-03, VIE-01, VIE-02 | mục 5 | Bảng vị thế và chi tiết cặp: đã có (bước 6); Bảng điều khiển: đã có (bước 7); sửa nhu cầu: chưa (bước 12) |
| UF-10 | Tài khoản: tạo, khóa, xóa | ADM-01, ADM-02 | mục 6 | Đã có |
| UF-11 | Dữ liệu cũ (11a) và nạp bù (11b) | POS-02, SUP-04.3 | mục 7 | 11a: đã có; 11b: chưa |
| UF-12 | Vai trò và ma trận quyền | ADM-04 | mục 8 | Đã có (bước 14, 27/10/2026) |
| UF-13 | Theo dõi cặp, ngưỡng, cấu hình chung | SUP-02, SUP-09, ADM-05 | mục 9 | Chưa (bước 9) |
| UF-14 | Danh sách cần mua | SUP-10 | mục 10 | Đã có (bước 15, 27/10/2026) |
| UF-15 | Đổi ngôn ngữ VI/EN và chế độ sáng/tối | ALL-04, ALL-05 | mục 11 | Đã có (task i18n T1 → T4) |
| UF-16 | Điều hướng bằng sidebar và ngăn kéo | ALL-06, ALL-07 | mục 12 | Chưa (mốc UI M2) |
| UF-17 | Đề nghị điều chuyển | SUP-13 | mục 12 | Có: API (TR-API) và giao diện (TR-UI, 17/11/2026); kiểm production sau deploy |
| UF-18 | Đồng ý đề nghị điều chuyển để tạo TO | SUP-14 | mục 13 | Đã code API và giao diện (T3, T4), chờ chạy đầu cuối ở T5 |
| UF-19 | Chuyển hàng chủ động từ chi tiết cặp | SUP-15 | mục 14 | Đã code SP, API và giao diện, chờ kiểm trên production |

Story không có flow riêng và lý do:

| Story | Lý do |
|---|---|
| ALL-02 (đổi mật khẩu, đăng xuất) | Hai thao tác một bước; AC đã nêu đủ rẽ nhánh (sai mật khẩu cũ → 400) |
| ADM-03 (nhật ký) | Chỉ đọc: lọc rồi xem; không có thao tác ghi |
| SUP-08 (lịch sử nạp) | Chỉ đọc, đi tiếp từ UF-02, UF-06, UF-07 |

## 2. UF-06 Nạp Master Data (US-SUP-01; BR-31, BR-31a)

Quyền `import.run` và phạm vi nhà máy `ALL` (vai trò `ASSIGNED` → 403). File `.xlsx` ≤ 20 MB.

```mermaid
flowchart TD
  A(["Mở Nạp dữ liệu, tab Master Data"]) --> B["Chọn file Master .xlsx"]
  B --> C{"Đuôi .xlsx, dưới 20 MB, nội dung đúng là Excel?"}
  C -- "Không" --> D["Báo lỗi file, chưa đọc gì"] --> B
  C -- "Có" --> E["Bấm Xem trước, server đọc và kiểm, không ghi"]
  E --> F{"Đủ sheet và cột bắt buộc?"}
  F -- "Không" --> G["Báo đúng tên sheet, cột thiếu"] --> B
  F -- "Có" --> H{"Có lỗi dòng chặn ghi?"}
  H -- "Có" --> I["Hiện bảng lỗi theo sheet, dòng, cột"] --> B
  H -- "Không" --> J["Hiện số dòng từng sheet, nếu file đã nạp thì báo nạp lúc nào"]
  J --> K["Bấm Ghi dữ liệu, gửi lại file"]
  K --> L{"Có import.run và phạm vi ALL?"}
  L -- "Không" --> M["403 kèm lý do"] --> B
  L -- "Có" --> N["Server kiểm lại, một transaction: thêm mã mới, cập nhật theo mã, giữ thuộc tính riêng"]
  N --> O{"Sheet Plants rỗng hoặc mã kho đang thuộc nhà máy khác?"}
  O -- "Có" --> P["Hoàn tác toàn bộ, báo 400 hoặc 409"] --> B
  O -- "Không" --> Q["Mã vắng trong file thì ngưng dùng, lưu file gốc, ghi nhật ký, commit"]
  Q --> R(["Hiện bảng số đếm: thêm, sửa, ngưng dùng"])
```

## 3. UF-07 Nạp Forecast (US-SUP-03; BR-14, BR-15b)

```mermaid
flowchart TD
  A(["Mở Nạp dữ liệu, tab Forecast"]) --> B["Chọn file RM Usage"]
  B --> C["Hệ thống đề xuất tháng nhu cầu là tháng chứa ngày lập, người dùng đổi được"]
  C --> D["Bấm Xem trước, không ghi"]
  D --> E{"Đủ sheet, cột; mã nhà máy và mã NL đều có trong Master?"}
  E -- "Không" --> F["Hiện lỗi dòng nêu rõ dòng vi phạm, từ chối ghi"] --> B
  E -- "Có" --> G{"Đã có version cùng tháng và cùng ngày lập?"}
  G -- "Có" --> H["Báo: nạp lại sẽ thay version cũ"] --> I
  G -- "Không" --> I["Bấm Ghi, gửi lại file"]
  I --> J{"Có import.run?"}
  J -- "Không" --> K["403"] --> B
  J -- "Có" --> L["Server kiểm lại, ghi một version trong một transaction, lưu file gốc, ghi nhật ký"]
  L --> M{"Lỗi khi ghi?"}
  M -- "Có" --> N["Hoàn tác, báo lỗi, version cũ giữ nguyên"] --> B
  M -- "Không" --> O(["Vị thế dùng dự báo mới"])
```

## 4. UF-08 Đề nghị mua (US-SUP-07; BR-25, BR-25a, BR-27, BR-27a, BR-27b)

Trạng thái: bảng ở đặc tả 6.4. Vòng đời đề nghị: SENT → MATCHED hoặc EXPIRED hoặc CANCELLED (trạng thái cuối).

```mermaid
flowchart TD
  A(["Mở Đề nghị mua, chọn ngày chốt"]) --> B["Hiện danh sách gợi ý lớn hơn 0 theo BR-25"]
  B --> C{"Có cặp nào cần mua?"}
  C -- "Không" --> D(["Báo không có gợi ý"])
  C -- "Có" --> E["Chọn dòng, sửa lượng, NCC và ngày cần điền sẵn"]
  E --> F{"Mọi dòng có lượng lớn hơn 0 và ngày cần không trước ngày tạo?"}
  F -- "Không" --> G["Báo lỗi dòng, không ghi dòng nào"] --> E
  F -- "Có" --> H["Tạo: mỗi đề nghị có mã duy nhất, trạng thái SENT, ghi nhật ký"]
  H --> I{"Xuất Excel?"}
  I -- "Có" --> J["Tải file: mã, nhà máy, NL, NCC, kg, ngày cần"] --> K
  I -- "Không" --> K["Danh sách đề nghị, chọn một đề nghị SENT để cập nhật"]
  K --> L{"Hành động?"}
  L -- "Đã có PO" --> M{"Có nhập số PO?"}
  M -- "Không" --> N["400, không đổi trạng thái"] --> K
  M -- "Có" --> O["MATCHED"]
  L -- "Hết hạn" --> P["EXPIRED"]
  L -- "Hủy" --> Q{"Xác nhận hủy?"}
  Q -- "Không" --> K
  Q -- "Có" --> R["CANCELLED"]
  O --> S(["Trạng thái cuối, đổi tiếp trả 409"])
  P --> S
  R --> S
```

## 5. UF-09 Vị thế → chi tiết cặp → sửa nhu cầu (US-POS-01, US-LOC-03, US-VIE-01, US-VIE-02; BR-03 → BR-16a, BR-05a, BR-05b)

Điểm vào có hai cách: mở thẳng "Vị thế", hoặc bấm một ô mức hoặc ô cặp trên Bảng điều khiển (AC-VIE-01.2).

```mermaid
flowchart TD
  A(["Mở Vị thế hoặc bấm ô trên Bảng điều khiển"]) --> B{"Đã có lần nạp ngày chốt nào?"}
  B -- "Chưa" --> C["Trạng thái trống, hướng dẫn nạp file nếu có import.run"] --> Z1(["Kết thúc"])
  B -- "Có" --> D["Hiện bảng vị thế ngày chốt mới nhất, thanh dữ liệu cũ nếu có (UF-11a)"]
  D --> E["Lọc theo nhà máy, Category, Nhóm, mức; tìm; sắp xếp; đổi 50, 20, 10, Tất cả"]
  E --> F["Chọn một dòng, mở chi tiết cặp"]
  F --> G{"Cặp thuộc phạm vi nhà máy của người dùng?"}
  G -- "Không" --> H["403, không hiện dữ liệu"] --> E
  G -- "Có" --> I["Hiện thành phần tính, ngưỡng, PO, TO, lệnh khóa, dự phóng 28 ngày"]
  I --> J{"Người dùng muốn sửa nhu cầu tháng?"}
  J -- "Không" --> Z2(["Quay lại danh sách hoặc kết thúc"])
  J -- "Có" --> K{"Có demand-override.edit và nhà máy trong phạm vi?"}
  K -- "Không" --> L["Không có nút sửa; API ghi trả 403"] --> Z2
  K -- "Có" --> M["Nhập kg, lý do, ngày áp dụng"]
  M --> N{"kg không âm, có lý do, nhà máy và NL còn hoạt động?"}
  N -- "Không" --> O["400, nêu lỗi, không ghi"] --> M
  N -- "Có" --> P["Thêm một dòng mới (không sửa dòng cũ), ghi nhật ký giá trị cũ và mới"]
  P --> Q["Tính lại DOI, mức; hiện cờ nhu cầu sửa tay"] --> I
  I --> R{"Muốn khóa hàng hoặc mở khóa ngay tại chi tiết cặp?"}
  R -- "Có, đủ quyền và trong phạm vi" --> S["Hộp thoại khóa (cặp điền sẵn, ngày chốt đang xem) hoặc mở khóa: tiếp UF-04"]
  S --> T["Lưu xong: tải lại chi tiết cặp và bảng Vị thế"] --> I
  R -- "Không có quyền" --> U["Không hiện nút; API vẫn 403"] --> Z2
  I --> V{"Muốn lên lịch giao cho cặp?"}
  V -- "Có delivery-plan.edit, trong phạm vi" --> W["Bấm + Lịch giao (dòng PO) hoặc Thêm lịch giao (PO bổ sung sau): hộp Thêm lịch giao mở ngay trong chi tiết cặp, điền sẵn ngày, kg, NCC"]
  W --> X["Lưu lịch giao: tải tuần của cặp, PUT cùng phạm vi cặp; lỗi 400/409 hiện trong hộp"] --> Y["Thông báo + liên kết Xem trên Kế hoạch giao; chi tiết cặp tải lại"] --> I
  I --> PR{"Thiếu nguồn hoặc có gợi ý mua, có purchase-request.create?"}
  PR -- "Có" --> PR2["Tạo đề nghị mua: hộp điền sẵn theo gợi ý mua / thiếu nguồn, POST /purchase-requests"] --> PR3["Thông báo + liên kết Danh sách đề nghị (dòng vừa tạo nổi); chi tiết cặp tải lại"] --> I
```

Điểm vào từ Bảng điều khiển: bấm ô cặp thì sang bảng Vị thế và khung chi tiết tự mở (AC-VIE-01.5, AC-POS-01.22). Nhánh V → Y: AC-SUP-06.10 → AC-SUP-06.14. Chủ dự án duyệt 15/11/2026, **chưa code**.

Sửa 02/12/2026 (chủ dự án duyệt): nhánh V → Y không rời Vị thế nữa (trước đây sang Kế hoạch giao, hộp Thêm dòng không có số lượng nên phải sang thẻ Bảng, 5–7 bước; nay 2–3 bước: bấm nút → kiểm số điền sẵn → Lưu) — AC-POS-01.88 → .91, AC-SUP-06.10 sửa. Nhánh PR → PR3: AC-POS-01.92, AC-SUP-07.38. Liên kết cũ `add=1` vẫn mở hộp Thêm dòng của Kế hoạch giao, nay có Ngày giao + Số tấn (AC-DEL-03.23).

Nhánh R → T (AC-LOC-02.6 → AC-LOC-02.8) và bố cục gọn của mục "Nhu cầu tháng" (AC-LOC-03.6, AC-LOC-03.7), bảng PO không cuộn ngang (AC-POS-01.21): chủ dự án duyệt 15/11/2026, **chưa code**. Luật khóa, mở khóa không đổi (UF-04).

## 6. UF-10 Tài khoản: tạo, khóa, xóa (US-ADM-01, US-ADM-02; A6, A7, D3)

```mermaid
flowchart TD
  A(["Mở Tài khoản (user.view)"]) --> B["Lọc, tìm, sắp xếp, phân trang danh sách"]
  B --> C{"Chọn việc"}
  C -- "Tạo" --> D["Nhập tên đăng nhập, họ tên, vai trò, nhà máy nếu có, mật khẩu tạm từ 8 ký tự"]
  D --> E{"Gán vai trò ADMIN mà người thao tác không phải ADMIN (A7)?"}
  E -- "Có" --> F["403, ghi nhật ký FAILURE"] --> B
  E -- "Không" --> G{"Vai trò ASSIGNED mà chưa chọn nhà máy, hoặc dữ liệu sai?"}
  G -- "Có" --> H["400, không tạo dòng"] --> D
  G -- "Không" --> I{"Trùng tên đăng nhập?"}
  I -- "Có" --> J["409"] --> D
  I -- "Không" --> K["201, hiện mật khẩu tạm trên màn hình, không gửi email"] --> Z1(["Quản trị viên chuyển mật khẩu tạm cho người dùng"])
  C -- "Khóa" --> L{"Tự khóa mình, hoặc đụng tài khoản ADMIN khi không phải ADMIN?"}
  L -- "Có" --> M["403"] --> B
  L -- "Không" --> N["Xác nhận, đặt IsActive = 0"] --> Z2(["Request kế tiếp của người đó bị 401 (A6)"])
  C -- "Xóa" --> O{"Tài khoản đã có dữ liệu?"}
  O -- "Có" --> P["409 nêu loại dữ liệu và số dòng, gợi ý khóa"] --> B
  O -- "Không" --> Q{"Tự xóa mình hoặc vi phạm A7?"}
  Q -- "Có" --> M
  Q -- "Không" --> R["204, xóa"] --> Z3(["Kết thúc"])
```

## 7. UF-11 Dữ liệu cũ (11a) và nạp bù (11b) (US-POS-02, US-SUP-04; BR-48, BR-38)

**UF-11a** chạy mỗi khi mở Trang chủ, Bảng điều khiển hoặc Vị thế (hiện thanh ở Trang chủ).

```mermaid
flowchart TD
  A(["Mở màn hình có thanh dữ liệu cũ"]) --> B["Lấy hôm nay theo APP_TIMEZONE và ngày chốt mới nhất của bộ 5 file"]
  B --> C{"Đã từng nạp bộ ngày chốt?"}
  C -- "Chưa" --> D["Không hiện thanh, màn hình có trạng thái trống riêng"] --> Z(["Kết thúc"])
  C -- "Có" --> E{"Ngày chốt ở tương lai?"}
  E -- "Có" --> F["Không hiện thanh"] --> Z
  E -- "Không" --> G{"Hôm nay trừ ngày chốt lớn hơn StaleDataDays?"}
  G -- "Không" --> F
  G -- "Có" --> H["Hiện thanh Dữ liệu cũ kèm ngày chốt đang có, không đổi mức cảnh báo"] --> Z
```

**UF-11b** là nhánh nạp bù của UF-02.

```mermaid
flowchart TD
  A(["Xem trước bộ 5 file (từ UF-02)"]) --> B{"Ngày chốt cũ hơn ngày chốt mới nhất của cùng loại file?"}
  B -- "Không" --> C["Ghi bình thường theo UF-02"] --> Z(["Kết thúc"])
  B -- "Có" --> D["Báo nạp bù kèm hai ngày"]
  D --> E{"Người dùng xác nhận nạp bù?"}
  E -- "Không" --> F["Quay lại chọn file"] --> A
  E -- "Có" --> G["Bấm Ghi, gửi confirmBackfill = true"]
  G --> H{"Server nhận confirmBackfill = true?"}
  H -- "Không" --> I["409, không ghi gì"] --> E
  H -- "Có" --> J["Ghi một transaction, lưu file gốc"] --> Z
```

## 8. UF-12 Vai trò và ma trận quyền (US-ADM-04; A1 → A4)

```mermaid
flowchart TD
  A(["Mở Phân quyền (role.view)"]) --> B["Danh sách vai trò, ma trận quyền"]
  B --> C{"Chọn việc"}
  C -- "Tạo hoặc sửa" --> D{"Vai trò là ADMIN hệ thống?"}
  D -- "Có" --> E["403, không sửa quyền, phạm vi"] --> B
  D -- "Không" --> F["Nhập mã, tên, phạm vi, tick quyền"]
  F --> G{"Mã đúng mẫu, không trùng mã hoặc tên, mã quyền hợp lệ?"}
  G -- "Không" --> H["400 hoặc 409, không ghi gì"] --> F
  G -- "Có" --> I["Ghi vai trò và quyền trong một transaction, ghi nhật ký"] --> J(["Request kế tiếp của người dùng thuộc vai trò dùng quyền mới (A6)"])
  C -- "Xóa" --> K{"Là ADMIN hệ thống?"}
  K -- "Có" --> E
  K -- "Không" --> L{"Vai trò còn người dùng?"}
  L -- "Có" --> M["409 kèm số người"] --> B
  L -- "Không" --> N["Xóa vai trò, dòng quyền xóa theo"] --> J
```

## 9. UF-13 Theo dõi cặp, ngưỡng, cấu hình chung (US-SUP-02, US-SUP-09, US-ADM-05; BR-12, BR-12a, BR-12b, BR-12c, BR-52 `PROPOSED`)

```mermaid
flowchart TD
  A(["Mở Danh mục"]) --> B{"Chọn việc"}
  B -- "Tắt hoặc bật theo dõi cặp (PLANNER)" --> C{"Tắt mà cặp còn PO Pending lớn hơn 0 (BR-52)?"}
  C -- "Không" --> D["Lưu cờ, cặp ẩn khỏi vị thế và đề xuất giao, lịch sử giữ nguyên"] --> Z(["Kết thúc"])
  C -- "Có" --> E["Hỏi lần hai: cặp vẫn còn đơn mua chờ nhận, chắc chắn?"]
  E --> F{"Người dùng xác nhận?"}
  F -- "Không" --> B
  F -- "Có" --> G["Gửi confirmDeactivate = true"] --> D
  B -- "Ghi đè ngưỡng của cặp" --> H["Nhập Critical, Warning, Overstock, SafetyDays, DeliveryDays, DeliveryQtyKg"]
  H --> I{"Đúng thứ tự BR-12a và trong dải cho phép?"}
  I -- "Không" --> J["400, không ghi"] --> H
  I -- "Có" --> K{"DeliveryQtyKg lớn hơn nhu cầu tháng hiệu lực (BR-12c)?"}
  K -- "Có" --> L["Cảnh báo mềm, vẫn lưu"] --> M["Lưu ghi đè"] --> Z
  K -- "Không" --> M
  B -- "Sửa cấu hình chung (ADMIN)" --> N["Nhập giá trị, ví dụ Critical, Warning, Overstock, StaleDataDays"]
  N --> O{"Critical nhỏ hơn Warning nhỏ hơn Overstock?"}
  O -- "Không" --> P["400, không đổi"] --> N
  O -- "Có" --> Q{"Làm ngưỡng ghi đè của cặp nào sai thứ tự (BR-12b)?"}
  Q -- "Có" --> R["Không lưu, báo danh sách cặp cần sửa hoặc xóa ghi đè"] --> N
  Q -- "Không" --> S["Lưu, ghi người sửa và thời điểm"] --> Z
```

## 10. Kiểm theo chuẩn của PDF

| Tiêu chí | Kết quả |
|---|---|
| Ít nhất 2 sơ đồ luồng chính | 16 flow: 5 ở đặc tả 6.2 → 6.9, 11 ở file này (kèm UF-11 có hai sơ đồ; UF-14 thêm 27/10/2026, UF-15 thêm 01/11/2026, UF-16 thêm 03/11/2026) |
| Ký hiệu đúng (Start/End oval, Decision thoi) | Mọi sơ đồ dùng `([ ])` cho Start/End và `{ }` cho Decision |
| Có điểm rẽ nhánh và vòng lặp lỗi | Mọi flow có ít nhất một Decision; vòng lỗi quay về bước nhập (mũi tên về `B`, `D`, `E`…) |
| Mỗi story chính trỏ tới ít nhất một flow | Mục 1; 4 story không có flow riêng kèm lý do |
| Mermaid chạy được | PASS: cả 9 sơ đồ của file này qua `mermaid.parse` (mermaid 11.4.1, trình duyệt tích hợp, 26/10/2026). 5 sơ đồ ở đặc tả mục 6 chưa kiểm lại trong gói này (`NOT_RUN`); CI không kiểm Mermaid |

## 10. UF-14 Danh sách cần mua (US-SUP-10; BR-34, BR-35, BR-36, BR-53; đặc tả 5.9; Q-027)

Trạng thái: CHỜ (WAITING) → ĐÃ CHUYỂN (CONVERTED) hoặc BỎ (DROPPED); hai trạng thái sau là cuối. Mỗi cặp (nhà máy, NL) chỉ một dòng CHỜ. Hệ thống không tự tạo đề nghị mua.

```mermaid
flowchart TD
  A(["Kế hoạch giao: bấm Đề xuất"]) --> B{"Cặp thiếu nguồn?"}
  B -- "Không" --> C(["Không có khung thiếu nguồn"])
  B -- "Có" --> D{"Có quyền purchase-need.edit?"}
  D -- "Không" --> E(["Nút Đưa vào danh sách cần mua bị tắt, có chú thích"])
  D -- "Có" --> F["Bấm Đưa vào danh sách cần mua: chỉ gửi cặp"]
  F --> G["Server tính lượng thiếu tới hết C+28 cộng mức an toàn"]
  G --> H{"Còn thiếu?"}
  H -- "Không" --> I(["400: cặp không còn thiếu nguồn"])
  H -- "Có" --> J{"Cặp đang có dòng CHỜ?"}
  J -- "Có" --> K["Cập nhật lượng và ngày chốt, không thêm dòng (200)"]
  J -- "Không" --> L["Thêm dòng CHỜ (201)"]
  K --> M["Ghi nhật ký purchase-need.update"]
  L --> N["Ghi nhật ký purchase-need.add"]
  M --> O["Đề nghị mua, tab Danh sách cần mua"]
  N --> O
  O --> P{"Đổi trạng thái dòng CHỜ?"}
  P -- "Đã chuyển" --> Q["CONVERTED, nhật ký purchase-need.status"]
  P -- "Bỏ (xác nhận)" --> R["DROPPED, nhật ký purchase-need.status"]
  Q --> S(["Trạng thái cuối, đổi tiếp trả 409"])
  R --> S
```

## 11. UF-15 Đổi ngôn ngữ VI/EN và chế độ sáng/tối (US-ALL-04, US-ALL-05; không có BR, đặc tả mục 9, 11; Q-059)

Hai lựa chọn độc lập, chỉ trên máy người dùng, không gọi API. Khóa lưu: `premixtrack_language` (`vi`, `en`), `premixtrack_theme` (`system`, `light`, `dark`).

```mermaid
flowchart TD
  A(["Mở trang (Đăng nhập hoặc sau đăng nhập)"]) --> B{"Đọc được localStorage?"}
  B -- "Không (bị chặn, ném lỗi)" --> C["Dùng mặc định: vi và system, giữ lựa chọn trong bộ nhớ của phiên"]
  B -- "Có" --> D{"Giá trị hai khóa hợp lệ?"}
  D -- "Không hoặc chưa có" --> C
  D -- "Có" --> E["Áp ngôn ngữ và chủ đề đã lưu"]
  C --> F["Hiện giao diện, đặt html lang và document.title"]
  E --> F
  F --> G{"Người dùng bấm nút ở Header hoặc góc màn Đăng nhập?"}
  G -- "Ngôn ngữ VI/EN" --> H["Đổi chữ mọi màn hình, html lang, document.title, tên truy cập của nút"]
  G -- "Sáng/tối: Theo máy, Sáng, Tối" --> I["Áp chủ đề; Theo máy thì theo prefers-color-scheme và đổi theo khi hệ điều hành đổi"]
  G -- "Không" --> Z(["Tiếp tục làm việc"])
  H --> J{"Ghi được localStorage?"}
  I --> J
  J -- "Có" --> K["Lưu đúng khóa tương ứng"] --> Z
  J -- "Không" --> L["Bỏ qua lỗi, lựa chọn vẫn có tác dụng trong phiên"] --> Z
  Z -. "Tải lại trang hoặc mở tab mới" .-> A
```

Thông báo lỗi do server trả và dữ liệu danh mục không đi qua nhánh "Đổi chữ" ở trên: giữ nguyên tiếng Việt (`AC-ALL-04.4`). Mermaid của mục này chưa chạy `mermaid.parse` (`NOT_RUN`).

## 12. UF-16 Điều hướng bằng sidebar và ngăn kéo (US-ALL-06, US-ALL-07; không có BR, đặc tả mục 9; Q-060)

Chỉ phía giao diện, không gọi API. Mục hiện ra theo quyền (`can`), quyền thật vẫn kiểm ở server. Trạng thái thu gọn không được ghi vào `localStorage` (`AC-ALL-07.4`).

```mermaid
flowchart TD
  A(["Đăng nhập xong, vào khung"]) --> B["Lọc mục theo quyền của người dùng"]
  B --> C{"Độ rộng màn hình?"}
  C -- "từ 1024px" --> D["Sidebar mở rộng: biểu tượng và nhãn"]
  C -- "768 đến 1023px" --> E["Sidebar chỉ biểu tượng, nhãn trong title và aria-label"]
  C -- "dưới 768px" --> F["Sidebar ẩn; Header một hàng có nút menu"]
  D --> G{"Bấm nút thu gọn?"}
  E --> G
  G -- "Có" --> H["Đổi giữa đầy đủ và chỉ biểu tượng, chỉ trong phiên"]
  G -- "Không" --> I{"Chọn một mục?"}
  H --> I
  F --> J{"Bấm nút menu?"}
  J -- "Không" --> Z(["Tiếp tục làm việc"])
  J -- "Có" --> K["Mở ngăn kéo, lớp phủ, khóa cuộn trang, focus vào ngăn kéo"]
  K --> L{"Đóng ngăn kéo?"}
  L -- "Esc, bấm lớp phủ, nút đóng, hoặc đổi cỡ qua 768px" --> M["Đóng, gỡ khóa cuộn, trả focus về nút menu"]
  L -- "Chọn một mục" --> N["Đóng ngăn kéo rồi điều hướng"]
  M --> Z
  I -- "Có" --> O{"Có quyền cho đường dẫn?"}
  N --> O
  O -- "Có" --> P(["Vào màn hình, mục đó có aria-current và dấu accent"])
  O -- "Không (mở thẳng đường dẫn)" --> Q(["Trang không có quyền, không gọi API dữ liệu"])
  I -- "Không" --> Z
```

Mermaid của mục này chưa chạy `mermaid.parse` (`NOT_RUN`).

## 12. UF-17 Đề nghị điều chuyển (US-SUP-13; BR-60 → BR-66)

Chủ dự án duyệt 16/11/2026, **chưa code**. Điểm vào: chi tiết cặp đang thiếu (mục "Nguồn điều chuyển") hoặc tab "Đề nghị điều chuyển" của màn Điều chuyển.

```mermaid
flowchart TD
  A(["Mở chi tiết cặp đang thiếu hoặc tab Đề nghị điều chuyển"]) --> B{"Có transfer-request.create và phạm vi ALL?"}
  B -- "Không" --> C["Chỉ xem đề nghị liên quan nhà máy mình; không có nút tạo; API 403"] --> Z1(["Kết thúc"])
  B -- "Có" --> D["Server tính dư của từng nhà máy khác (BR-60) và lượng thiếu của nhà máy nhận (BR-61)"]
  D --> E{"Có nhà máy dư và nhà máy nhận còn thiếu?"}
  E -- "Không" --> F["Không có đề xuất; vẫn dùng gợi ý mua (BR-25a, BR-62)"] --> Z1
  E -- "Có" --> G["Hiện dòng đề xuất: nhà máy cho, dư, số kg đề xuất"]
  G --> H["Bấm Đề nghị điều chuyển: sửa kg, ngày cần (mặc định hôm nay + TransferLeadDays)"]
  H --> I{"Server tính lại: kg nguyên > 0, không vượt dư, ngày cần hợp lệ?"}
  I -- "Không" --> J["400, nêu lý do và số kg tối đa, không ghi"] --> H
  I -- "Có" --> K["Tạo đề nghị SENT, mã TRyyMMdd-nnn, ghi nhật ký"]
  K --> L["Gợi ý mua của nhà máy nhận giảm theo BR-62"]
  L --> M["Xuất Excel gửi người tạo TO trên D365"]
  M --> N["Nạp file TO của ngày chốt sau"]
  N --> O{"Có TO cùng nguyên liệu, cùng tuyến, nạp sau ngày tạo (BR-65)?"}
  O -- "Không" --> P["Giữ SENT; người dùng có thể đổi EXPIRED hoặc CANCELLED"] --> Z2(["Kết thúc"])
  O -- "Có" --> Q["Hiện ứng viên khớp; người dùng xác nhận"]
  Q --> R["MATCHED kèm số TO; TO thật đi tiếp luồng UF-05: đi đường, đã nhận"] --> Z2
```

Mermaid của mục này chưa chạy `mermaid.parse` (`NOT_RUN`).

## 13. UF-18 Đồng ý đề nghị điều chuyển để tạo TO (US-SUP-14; BR-67 → BR-70)

Chủ dự án duyệt thiết kế và AC ngày 18/11/2026; API và giao diện đã code (T3, T4), chờ chạy đầu cuối ở T5. ERP ở flow này là ERP giả lập MOCK_SV phục vụ demo, không phải D365 thật (Q-107). Điểm vào: nút "Tạo TO" ở chi tiết cặp hoặc dòng SENT ở tab "Đề nghị điều chuyển".

```mermaid
flowchart TD
  A(["Mở chi tiết cặp đang thiếu"]) --> B["Bấm Tạo TO, xác nhận form đề nghị của F09"]
  B --> C["Tạo đề nghị TR trạng thái SENT, chưa gọi ERP"]
  C --> D["Chuyển sang tab Đề nghị điều chuyển, làm nổi dòng vừa tạo"]
  D --> E{"Người xem có transfer-request.status và phạm vi ALL?"}
  E -- "Không" --> F["Chỉ xem, không có Hủy và Đồng ý; API 403"] --> Z1(["Kết thúc"])
  E -- "Có" --> G{"Chọn thao tác trên dòng SENT"}
  G -- "Hủy" --> H{"Đề nghị đã từng gửi ERP?"}
  H -- "Chưa" --> I["CANCELLED, ghi nhật ký"] --> Z1
  H -- "Rồi" --> J{"Tra ERP theo mã đề nghị"}
  J -- "Không có TO" --> I
  J -- "Có TO" --> S
  J -- "ERP không phản hồi" --> K["424, giữ SENT"] --> G
  G -- "Đồng ý" --> L{"Đã cấu hình nguồn ghi ERP?"}
  L -- "Chưa" --> M["Nút khóa kèm lý do; API 424 ERP_NOT_CONFIGURED"] --> Z1
  L -- "Rồi" --> N["Chọn ngày xuất dự kiến"]
  N --> O{"Ngày không trước hôm nay và đề nghị còn SENT?"}
  O -- "Sai ngày" --> P["400, không gọi ERP"] --> N
  O -- "Không còn SENT" --> Q["409, không gọi ERP"] --> Z1
  O -- "Hợp lệ" --> R{"Gọi POST transfer-orders với requestCode"}
  R -- "Lỗi, quá giờ, từ chối, phản hồi sai" --> T["424, giữ SENT, nhật ký FAILURE"] --> G
  R -- "201 hoặc 200 replay" --> S["Trong một transaction: ghi lần ERP_API, dòng TO Created, đề nghị MATCHED, nhật ký SUCCESS"]
  S --> U["TO hiện ở Danh sách TO: Chưa xuất; dự phóng hai nhà máy tính theo BR-69"]
  U --> V["MOCK_SV tự chuyển Shipped khi tới ngày xuất dự kiến"]
  V --> W["Nạp file TO: ghi đè đúng dòng (BR-70), BR-20 tiếp quản"]
  W --> Y["MOCK_SV tự chuyển Received vào ngày xuất + số ngày vận chuyển"]
  Y --> X["Nạp file TO: đã nhận; dòng thời gian đủ sáu bước"] --> Z2(["Kết thúc"])
```

Mermaid của mục này chưa chạy `mermaid.parse` (`NOT_RUN`).

## 14. UF-19 Chuyển hàng chủ động từ chi tiết cặp (US-SUP-15; BR-71 → BR-73)

Chủ dự án duyệt 19/11/2026; đã code SP, API và giao diện, chờ kiểm trên production. Điểm vào: nút "Chuyển hàng" ở chi tiết cặp, mọi mức. Sau khi tạo đề nghị SENT, đi tiếp UF-18 từ bước chọn Hủy hoặc Đồng ý.

```mermaid
flowchart TD
  A(["Mở chi tiết cặp ở bất kỳ mức nào"]) --> B{"Có transfer-request.create và phạm vi ALL?"}
  B -- "Không" --> C["Không có nút Chuyển hàng; API 403"] --> Z1(["Kết thúc"])
  B -- "Có" --> D["Bấm Chuyển hàng; server trả các nhà máy đang theo dõi nguyên liệu kèm trần ở ngày chốt mới nhất"]
  D --> E{"Có nhà máy khác đang theo dõi?"}
  E -- "Không" --> F["Báo không có nhà máy khác, không cho đi tiếp"] --> Z1
  E -- "Có" --> G["Chọn Chuyển đi hoặc Nhận về, chọn nhà máy còn lại"]
  G --> H{"Trần của nhà máy cho lớn hơn 0?"}
  H -- "Không" --> I["Hiện tối đa 0 kg, khóa nút đi tiếp"] --> G
  H -- "Có" --> J["Nhập số kg, ngày cần; xem tóm tắt và xác nhận"]
  J --> K{"Server tính lại: dữ liệu hợp lệ, không vượt trần?"}
  K -- "Không" --> L["400 kèm lý do và số kg tối đa, không ghi"] --> J
  K -- "Có" --> M{"Còn lại dưới mức giữ và chưa có cờ xác nhận?"}
  M -- "Có" --> N["400 kèm số liệu; hộp cảnh báo yêu cầu đánh dấu xác nhận"]
  N -- "Không xác nhận" --> J
  N -- "Xác nhận" --> O["Gửi lại với confirmBelowWarning = true"] --> K
  M -- "Không" --> P{"Tổng SENT đi từ cặp còn đúng như lúc tính trần?"}
  P -- "Không" --> Q["409 số liệu vừa đổi, không ghi; tải lại trần"] --> D
  P -- "Có" --> R["Trong một transaction: tạo đề nghị SENT, ghi nhật ký"]
  R --> S["Chuyển sang tab Đề nghị điều chuyển, làm nổi dòng vừa tạo"]
  S --> T["Đi tiếp UF-18: Hủy hoặc Đồng ý tạo TO"] --> Z2(["Kết thúc"])
```

Mermaid của mục này chưa chạy `mermaid.parse` (`NOT_RUN`). Bước kiểm tổng SENT theo Q-120.

## 15. UF-20 Xem báo cáo (US-RPT-00 → US-RPT-05; BR-74 → BR-80)

Chủ dự án duyệt 20/11/2026 (Gói module M15), chưa code. Luồng chỉ đọc, không có bước ghi; năm tab dùng chung một luồng, chỉ khác bộ lọc riêng.

```mermaid
flowchart TD
  A(["Bấm mục Báo cáo trên thanh bên hoặc mở /reports"]) --> B{"Có report.view?"}
  B -- "Không" --> C["Trang không có quyền, không gọi API dữ liệu; API 403"] --> Z1(["Kết thúc"])
  B -- "Có" --> D["Mở tab theo ?tab= (mặc định Lịch nhập), điền bộ lọc mặc định của tab"]
  D --> E{"Khoảng ngày, kiểu kỳ hợp lệ?"}
  E -- "Không" --> F["Báo lỗi dưới ô lọc, không gọi API"] --> D
  E -- "Có" --> G["GET /api/v1/reports/... kèm bộ lọc, trang, sắp xếp"]
  G --> H{"Server: nhà máy trong phạm vi?"}
  H -- "Không" --> I["403, hiện thông báo"] --> D
  H -- "Có" --> J["SP lọc theo phạm vi, trả dòng thô theo ngày; domain gom kỳ, tính số; service sắp xếp, cắt trang"]
  J --> K{"Có dòng nào?"}
  K -- "Không" --> L["Trạng thái rỗng kèm lời nhắc của tab"] --> Z2(["Kết thúc"])
  K -- "Có" --> M["Vẽ biểu đồ từ khối chart (toàn bộ dòng sau lọc) và bảng của trang đang xem"]
  M --> N{"Đổi trang, sắp xếp, tìm, lọc?"}
  N -- "Đổi bộ lọc hoặc tìm" --> G
  N -- "Đổi trang hoặc sắp xếp" --> G
  N -- "Bấm dòng NCC của Lịch nhập (có delivery-plan.view)" --> O["Mở Kế hoạch giao đúng nhà máy và tuần"] --> Z2
```

Mermaid của mục này chưa chạy `mermaid.parse` (`NOT_RUN`).
