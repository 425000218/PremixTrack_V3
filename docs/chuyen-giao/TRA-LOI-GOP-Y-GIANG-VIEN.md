# Trả lời góp ý của giảng viên về quy trình dữ liệu

Soạn ngày 17/11/2026 (việc D, phiên tài liệu). Bản nháp để chủ dự án đọc rồi đưa giảng viên và hội đồng. Mỗi câu có: câu hỏi, trả lời ngắn, nguồn trong repo, trạng thái. Câu còn thiếu có mã `Q-082 → Q-089` ở `docs/open-questions.md`, kèm đề xuất. Mọi khẳng định dưới đây đã đối chiếu với code ở `dev` (`1b3c039`), không chỉ với tài liệu.

Cách đọc trạng thái: **ĐÃ CÓ** = chạy được trên bản hiện tại; **MỘT PHẦN** = một phần chạy, phần còn lại ghi rõ; **CHƯA** = chưa có.

## Bảng tóm tắt

| # | Câu hỏi của giảng viên | Trạng thái | Câu hỏi mở |
|---|---|---|---|
| 1 | Quy trình và tần suất cập nhật dữ liệu; dữ liệu trả về bằng cách nào | MỘT PHẦN | Q-082 |
| 2 | Ghi vào có ghi đè không; đối soát giữa hai ngày (PO pending, tồn và lượng dùng, phiếu nhập) | MỘT PHẦN | Q-083 |
| 3 | Cách lưu, quản lý dữ liệu; xử lý và dùng dữ liệu (cảnh báo, tồn bị khóa, gợi ý mua, lịch giao) | ĐÃ CÓ | — |
| 4 | Xuất báo cáo nào, gửi đi đâu, theo mẫu nào | MỘT PHẦN | Q-084 |
| 5 | Quy trình webapp: tổ chức dữ liệu; xem, thêm, sửa, xóa; khai phá | MỘT PHẦN | Q-085 |
| 6 | Mốc thời gian lấy dữ liệu (6h, 7h) để không trùng | MỘT PHẦN | Q-086 |
| 7 | Lấy dữ liệu mất bao lâu, xử lý bao lâu | MỘT PHẦN (đã đo phần hệ thống trên production 18/11) | Q-087 |
| 8 | Đơn đã xử lý (PO, TO) không bị tính trùng vào ngày hôm sau | MỘT PHẦN | Q-088 |
| + | Hướng mở rộng: lấy bộ 5 file từ ERP giả lập qua API, quét thư mục máy chủ, kéo thả file | ĐÃ CÓ trên production (MOCK_SV chạy trong LXC 101 từ 18/11/2026; đã nạp bù 18 ngày chốt) | Q-089 |
| ++ | Khi ERP mất kết nối: V3 làm việc độc lập thế nào, đồng bộ lại ra sao | ĐÃ CÓ phần đọc (nạp bù theo ngày); phần ghi ngược sang ERP là đề xuất | Q-100 |

Tổng: **1 ĐÃ CÓ, 7 MỘT PHẦN, 0 CHƯA** trong 8 câu của giảng viên; mục mở rộng ghi riêng.

## Nền chung để đọc các câu trả lời

- Nguồn dữ liệu là **Master Data** và **5 file ERP (D365) mỗi ngày chốt**: On Hand, Inventory Movement Report, PO Pending, PO receipt, TransferOrderInquiry (`business-rules.md` BR-15). Hệ thống **không kết nối trực tiếp D365**; người dùng xuất file Excel từ ERP rồi nạp (đặc tả mục 10).
- **Ngày chốt C** = ngày của số liệu. File tên "Cut off 06h D" là số cuối ngày D−1 nên C = D−1 (BR-15e). Mọi phép tính và hiển thị dùng C.
- Hệ thống **không lưu số tính ra** (tồn khả dụng, DOI, mức cảnh báo…); tính lại mỗi lần xem từ dữ liệu thô (BR-13). Công thức nằm ở một nơi, thư mục `domain/` của server (`.agent/rules.md`, mục Kiến trúc; G3).
- Mọi thao tác dữ liệu đi qua stored procedure `dbo.usp_<Module>_<HànhĐộng>` có `TRY…CATCH`, nhiều bước thì có transaction (`.skill/Architechture.md`; `.agent/rules.md` mục Dữ liệu).

---

## Câu 1. Quy trình cập nhật dữ liệu, tần suất, dữ liệu trả về bằng cách nào

**Trả lời ngắn.** Mỗi sáng người lập kế hoạch (PLANNER) xuất 5 file từ D365, vào màn "Nạp dữ liệu", chọn đủ 5 file. Hệ thống đọc ngày trong tên file, kiểm tra và **xem trước** (chưa ghi gì), người dùng bấm **Ghi** thì cả 5 file được ghi trong **một transaction** (lỗi giữa chừng thì hoàn tác hết). Tần suất: **một lần mỗi ngày chốt**, mỗi ngày làm việc (không có file Chủ nhật, ngày lễ; phát sinh những ngày đó gộp vào file kế tiếp, BR-06 Q-017). Riêng Forecast (dự báo nhu cầu) nạp **cuối mỗi tuần**, mỗi file là một version. Sau khi nạp, bảng Vị thế, Bảng điều khiển, gợi ý tự tính lại từ dữ liệu mới; dữ liệu "trả về" người dùng qua API `/api/v1` (JSON) cho giao diện, và qua file Excel/ảnh khi xuất (câu 4). Nếu quá hạn thì thanh "Dữ liệu cũ" cảnh báo (BR-48).

**Hai cách đưa bộ 5 file vào (đã có ở `dev`, 17/11/2026):** (1) **tải file lên** (chọn hoặc kéo thả); (2) **"Lấy từ ERP"**: người dùng chỉ chọn ngày, server gọi ERP giả lập và đi qua đúng luồng kiểm, xem trước, ghi như cách (1). Xem "Hướng mở rộng" cuối tài liệu.

**Còn thiếu (vì sao MỘT PHẦN).** Cả hai cách đều do **người bấm**, chưa có lịch tự động; ERP giả lập chưa deploy lên LXC 101, và web chưa kết nối D365 thật (đặc tả mục 10). Quét thư mục ở máy chủ (B2) làm ở PR sau.

**Nguồn.**
- Quy trình hằng ngày: đặc tả `DAC-TA-NGHIEP-VU-PREMIXTRACK.md` mục 6.1 và 6.3 (User Flow 2), mục 5.3; `docs/flows/USER-FLOWS.md`.
- Quy tắc: BR-15, BR-15e, BR-17, BR-22, BR-48; `USER-STORIES.md` US-SUP-04 (AC-SUP-04.1, AC-SUP-04.2), US-SUP-03 (Forecast).
- Code: `server/src/modules/import/controllers/daily-set-import.controller.ts` (`POST /imports/daily-set/preview` và `POST /imports/daily-set`), `services/import-daily-set.service.ts` (một transaction: ONHAND → MOVEMENT → PO_PENDING → POR → TRANSFER), `domain/dates.ts` (đọc ngày từ tên file), `domain/dailySet.ts` (đủ 5 loại, cùng ngày chốt).

## Câu 2. Ghi dữ liệu vào có ghi đè không; đối soát giữa hai ngày

**Trả lời ngắn về ghi đè.** Mỗi loại file có cách ghi riêng, theo đặc tả mục 8.3 (đã đối chiếu với các stored procedure):

| Dữ liệu | Cách ghi | SP | Quy tắc |
|---|---|---|---|
| On Hand (SOH), Movement, PO Pending | Xóa rồi chèn **theo ngày chốt** của lần nạp. Mỗi ngày chốt là một "ảnh chụp" riêng; ngày khác **không bị đụng** (lịch sử được giữ). Nạp lại đúng ngày C thì thay, không nhân đôi | `usp_Import_OnHand`, `_Movement`, `_PoPending` | BR-15, BR-15c; AC-SUP-04.4 |
| PO receipt (phiếu nhập) | Xóa các dòng có **ngày nhận nằm trong khoảng ngày của tên file** (`PO receipt DDMMYY-DDMMYY`), rồi chèn; ngày ngoài khoảng giữ nguyên. Phiếu đã lưu ở ngày ngoài khoảng thì báo lỗi dòng, không ghi đè | `usp_Import_PoReceipt` | BR-18 |
| Transfer Order (TO) | **Cập nhật theo khóa (số TO, nguyên liệu)**, giữ bản mới nhất: chỉ ghi đè khi ngày chốt lần nạp ≥ ngày chốt lần nạp đã ghi dòng đó; file cũ hơn chỉ thêm dòng chưa có. Nhờ vậy nạp bù ngày cũ không làm trạng thái TO lùi | `usp_Import_Transfer` | BR-19a, BR-42 |
| Forecast | Xóa theo (tháng, version, nhà máy có trong file), chèn lại; không đụng nhà máy khác | `usp_Import_Forecast` | BR-15b, BR-56 |

Hệ thống còn có **bảo vệ khi ghi đè nhầm**: file có ngày chốt cũ hơn ngày mới nhất đã có thì xem trước báo **"nạp bù"** và Ghi phải kèm xác nhận, thiếu thì lỗi 409 không ghi gì (BR-38); xem trước báo nếu file này **trùng nội dung (SHA-256)** với lần nạp trước (`alreadyImported`); POR và PO Pending phải nạp **cùng lúc** để không tính trùng hay mất hàng (BR-17).

**Trả lời ngắn về đối soát giữa hai ngày.**
- *Tồn kho và lượng sử dụng từng ngày:* có. SOH và Movement lưu **mỗi ngày chốt một bộ**, nên xem lại được từng ngày (chọn ngày chốt ở Vị thế, `GET /position/snapshot-dates`). Movement là số **lũy kế từ ngày 1 của tháng**; lượng dùng của một ngày = MTD tại C − MTD ở ngày chốt liền trước cùng tháng (BR-15a, `usp_Import_GetPreviousMovement`).
- *Phiếu nhập kho từng ngày:* có. Phiếu lưu theo **ngày nhận** (`InventoryDate`); khi nạp, hệ thống tự kiểm: **tổng phiếu nhập của khoảng ngày = Receive của Movement** (MTD hôm nay − MTD ngày chốt trước), lệch thì ghi cảnh báo `POR_EQ_RECEIVE` (BR-15d; `domain/qualityChecks.ts`, `usp_Import_GetReceiptsBetween`).
- *Khớp PO pending giữa hai ngày:* có một phần. PO Pending lưu **mỗi ngày chốt một bản**; khớp "đề nghị mua → PO" dùng bản mới nhất và so với **ngày chốt liền trước** để nhận ra PO **mới xuất hiện** (BR-27b theo mã đề nghị trong ghi chú PO; BR-27e theo NCC, chỉ gợi ý, người dùng xác nhận). Ngoài ra còn kiểm chéo cùng ngày: Closed = SOH, SOH TRANSIT = tổng TO đang xuất, số lượng là bội số bao (BR-15d).

**Còn thiếu (vì sao MỘT PHẦN).** **Chưa có màn hình "so sánh hai ngày chốt"** hiển thị cạnh nhau chênh lệch PO pending, tồn, lượng dùng, phiếu nhập giữa ngày X và ngày Y; hiện đối soát bằng (a) cảnh báo chất lượng tự sinh khi nạp, (b) xem lại từng ngày chốt, (c) khớp PO theo gợi ý. Ghi đè do nạp lại cùng ngày cũng **chưa có dòng báo riêng** "sẽ thay dữ liệu đã nạp của ngày C bằng file khác" (chỉ báo trùng nội dung và nạp bù). Xem Q-083.

**Nguồn.** `database/procedures/import/usp_Import_*.sql`; đặc tả mục 8.3; BR-15a, BR-15d, BR-18, BR-19a, BR-17, BR-38, BR-27b, BR-27e; US-SUP-04 (AC-SUP-04.3, .4), US-SUP-08; `server/src/modules/import/domain/qualityChecks.ts`, `domain/importChanges.ts`.

## Câu 3. Cách lưu và quản lý dữ liệu; xử lý và dùng dữ liệu

**Trả lời ngắn.**
- **Lưu:** SQL Server (mức tương thích 150), 28 bảng (đếm `CREATE TABLE` trong file schema), ràng buộc đủ 6 loại (NOT NULL, UNIQUE, PK, FK, CHECK, DEFAULT; baseline đếm bằng test ở `database/baseline.json`). Bảng dữ kiện khóa theo ngày chốt (ví dụ `UQ_SOH_Key (SnapshotDate, FactoryID, MaterialID)`), có `sys_Import_Batch` ghi mỗi lần nạp (loại, ngày chốt, ngày cut-off, người nạp, thời điểm, số dòng, SHA-256 file) và `sys_Audit_Log` ghi nhật ký cũ/mới cho thao tác quan trọng (BR-53). File Excel gốc được **lưu lại** theo `<loại>/<BatchID>_<tên gốc>` để tải lại và xem nội dung (US-SUP-12).
- **Xử lý:** từ dữ liệu thô, server tính tồn khả dụng (BR-03), tiêu hao/ngày (BR-05 → BR-08), DOI và **mức cảnh báo** CRITICAL / WARNING / BALANCED / OVERSTOCK (BR-09, BR-10), dự phóng 28 ngày (BR-34).
- **Dùng:** (1) **Cảnh báo**: Bảng điều khiển đếm theo mức, thêm cờ như tồn không dùng, cần đặt hàng, tiêu hao lệch dự báo (BR-49 → BR-51); (2) **Tồn bị khóa**: PLANNER khóa/mở khóa hàng chờ kiểm nghiệm, tổng khóa không vượt SOH, tồn khả dụng trừ phần khóa (BR-03, BR-04, BR-28, BR-28a); (3) **Gợi ý mua**: 10 ngày tiêu hao nếu DOI < 7, 8 ngày nếu 7 ≤ DOI ≤ 15, đã trừ PO chưa giao và đề nghị đang gửi (BR-25, BR-25a), rồi tạo đề nghị mua có mã, xuất Excel cho bộ phận mua; (4) **Lên lịch giao**: nút "Đề xuất" tính lịch giao theo mốc cần hàng về trước, định mức một chuyến, nguồn là PO còn lại (BR-36 → BR-36c), người dùng sửa rồi Lưu; thiếu nguồn thì đưa vào Danh sách cần mua (BR-36d, F08b).
- **Kiến trúc:** 3 lớp Controller → Service (có `domain/`) → Repository gọi stored procedure; quyền kiểm ở server mỗi request, phạm vi theo nhà máy (BR-45, BR-58, BR-59).

**Nguồn.** `database/schema/PremixTrack_V3_Schema.sql`; `docs/domain/business-rules.md` mục 2 và 4; đặc tả mục 5.4 → 5.9, mục 8, Phụ lục E.0; `USER-STORIES.md` US-VIE-01, US-VIE-02, US-LOC-02 (khóa hàng), US-SUP-05, US-SUP-07, US-SUP-10, US-SUP-12; `.skill/Architechture.md`.

## Câu 4. Sau khi xử lý thì xuất báo cáo nào, gửi đi đâu, theo mẫu nào

**Trả lời ngắn.** Hệ thống xuất **tệp để người dùng tải về**, không tự gửi đi:

| Báo cáo | Định dạng, tên file | Dùng để | Quyền | Nguồn |
|---|---|---|---|---|
| Bảng vị thế (đúng bộ lọc, sắp xếp, cột đang hiện) | `.xlsx`, `vi-the-<yyyyMMdd>.xlsx`, số là ô số, ngày là ô ngày, chống công thức độc (ô bắt đầu `=`, `+`, `-`, `@`) | Gửi cấp trên, làm việc tiếp | `position.view` (FACTORY chỉ thấy nhà máy được gán) | US-POS-03, AC-POS-03.1 → .5; `GET /position/export` |
| Kế hoạch giao tuần | `.xlsx`, `ke-hoach-giao-<yyyyMMdd Thứ 2>.xlsx`, mỗi chuyến một dòng | Đối chiếu với NCC, kho nhận | `delivery-plan.view` | US-DEL-01, AC-DEL-01.1 → .4 |
| Lịch giao dạng ảnh cho **từng NCC** | `.png` nền trắng, hoặc ZIP `lich-giao-<mã NCC>-<yyyyMMdd>.png`; không lộ NCC khác, tồn kho hay mức cảnh báo | Gửi NCC qua Zalo hoặc email do người dùng tự gửi | `delivery-plan.view` | US-DEL-02, AC-DEL-02.1 → .7 |
| Đề nghị mua | `.xlsx`: mã, nhà máy, nguyên liệu, NCC, kg, ngày cần | Bộ phận mua tạo PO trên D365, **ghi mã đề nghị vào ghi chú PO** để khớp lại | `purchase-request.export` | US-SUP-07, AC-SUP-07.2; đặc tả mục 10; `POST /purchase-requests/export` |
| Đề nghị điều chuyển | `.xlsx` | Gửi các nhà máy cho và nhận | `transfer-request.export` | US-SUP-13, AC-SUP-13.6; `POST /transfer-requests/export` |

**Gửi đi đâu.** Người dùng tự gửi tệp (email, Zalo, chuyển cho bộ phận mua). **Hệ thống không gửi email, không gửi thông báo**, không lưu ảnh lịch giao ở server, không có trạng thái "Đã gửi" (đặc tả mục 10; AC-DEL-02.6). Mã đề nghị mua ghi vào ghi chú PO là cách **đưa kết quả quay lại** ERP.

**Còn thiếu (vì sao MỘT PHẦN).** (1) Các mẫu trên do nhóm tự thiết kế theo nhu cầu đã hỏi chủ dự án; **chưa có mẫu báo cáo do đơn vị hoặc giảng viên ban hành**; (2) chưa có báo cáo định kỳ tự gửi (lịch gửi chưa làm, đặc tả chỉ chừa hàm "hôm nay" theo múi giờ); (3) Bảng điều khiển chưa xuất tệp. Xem Q-084.

**Nguồn.** `USER-STORIES.md` các story trên; `DAC-TA-NGHIEP-VU-PREMIXTRACK.md` mục 10; `docs/lich-su/tien-do-lich-su.md` L7, L9 (XU: kiểm production 14/11/2026).

## Câu 5. Quy trình webapp: tổ chức dữ liệu; xem, thêm, sửa, xóa; khai phá

**Trả lời ngắn.** Dữ liệu chia ba nhóm, mỗi nhóm có quy tắc thao tác riêng (BR-31, BR-46, BR-26):

| Nhóm | Ví dụ | Xem | Thêm | Sửa | Xóa |
|---|---|---|---|---|---|
| **Từ ERP, chỉ đọc trên web** | Nhà máy, nguyên liệu, NCC, cặp nhà máy–NL; SOH, Movement, PO Pending, PO receipt, TO | Có (lọc, tìm, sắp xếp, phân trang Tất cả/50/20/10) | **Chỉ bằng nạp file**; Master có thể nhập tay qua đường nạp Master (BR-39b); PO, tồn, Movement, TO **không nhập tay** | Chỉ nạp lại; TO cập nhật theo khóa (BR-19a) | **Không xóa** mã đã có dữ liệu; mã vắng trong Master mới thì "ngưng dùng" (`IsActive = 0`), vẫn xem được (BR-31a) |
| **Thuộc tính riêng của web** | Ngưỡng theo cặp, số ngày an toàn, nhu cầu tháng sửa tay, bật/tắt theo dõi, cấu hình chung | Có | Có | Có; sửa nhu cầu tháng **chỉ thêm dòng mới**, bắt buộc lý do, giữ lịch sử (BR-05a) | Không xóa lịch sử |
| **Do người dùng tạo** | Lệnh khóa hàng, kế hoạch giao, đề nghị mua, đề nghị điều chuyển, tài khoản, vai trò | Có | Có (theo quyền) | Có: khóa → mở khóa (ghi người, thời điểm, `EndDate`, BR-28); kế hoạch giao lưu cả lưới (BR-26c); đề nghị đổi trạng thái SENT → MATCHED/EXPIRED/CANCELLED rồi **khóa trạng thái cuối** (BR-27a); tài khoản khóa, không xóa cứng | Kế hoạch giao: dòng vắng trong lưới được xóa khi Lưu; còn lại **không xóa**, chuyển trạng thái |

Mọi thay đổi quan trọng ghi `sys_Audit_Log` kèm giá trị cũ/mới (BR-53). Quyền xem và sửa kiểm theo **ma trận quyền động** đọc từ CSDL mỗi request, phạm vi theo nhà máy (đặc tả mục 3.3, BR-58, BR-59).

**"Khai phá dữ liệu" (lấy dữ liệu ra làm gì).** Theo nghĩa nghiệp vụ của đề tài: từ dữ liệu thô tính ra **thông tin hành động** gồm mức cảnh báo, ngày dự kiến hết hàng, số ngày được bảo vệ, lệch tiêu hao so với dự báo, dự phóng 28 ngày, gợi ý mua, đề xuất lịch giao, đề xuất điều chuyển giữa nhà máy (câu 3; BR-09, BR-34, BR-36, BR-49 → BR-51, BR-61). Đây là **công thức xác định, giải thích được**, không phải học máy hay mô hình dự đoán: đặc tả mục 2.3 (non-goals) loại trừ AI, JRP, gom chuyến, điều xe.

**Còn thiếu (vì sao MỘT PHẦN).** Hai chỗ cần thống nhất cách hiểu với giảng viên: (1) **không có thao tác "xóa lần nạp sai"**; cách sửa là nạp lại đúng ngày (thay thế); (2) "khai phá" nếu hiểu là data mining hoặc học máy thì **không có** (đã loại trong phạm vi). Xem Q-085.

**Nguồn.** `business-rules.md` BR-05a, BR-26 → BR-26c, BR-27a, BR-28, BR-31, BR-31a, BR-39b, BR-46, BR-53, BR-58; đặc tả mục 2.3, 3.3, 5.2 → 5.8; `docs/domain/roles-permissions.md`; `docs/flows/USER-FLOWS.md`.

## Câu 6. Lấy dữ liệu lúc 6h, 7h có người cập nhật thêm: chọn mốc nào để không trùng

**Trả lời ngắn.** Hệ thống **khóa dữ liệu theo ngày chốt, không theo giờ**. File "Cut off 06h D" là số cuối ngày D−1 nên **C = D−1**; mọi ảnh chụp tồn kho, Movement, PO Pending chỉ có **một bản cho mỗi C** (ràng buộc `UQ_SOH_Key`, `UQ_Mov_Key`, `UQ_POP_Key`). Hệ quả với tình huống giảng viên nêu:
- Dữ liệu lúc 6h và lúc 7h **của cùng ngày C** không thể cùng tồn tại: nạp lần sau **thay** lần trước (xóa theo `SnapshotDate` rồi chèn), nên **không bị cộng đôi**. Lần nạp cũ vẫn nằm trong lịch sử nạp kèm file gốc, nên truy được.
- Số phát sinh một ngày tính bằng **chênh lệch hai ngày chốt** (MTD hôm nay − MTD ngày chốt trước, BR-15a), nên một người cập nhật thêm lúc 7h không làm lượng dùng bị đếm hai lần, miễn là file cuối cùng của ngày C là file được giữ.
- Phiếu nhập (POR) tính theo **ngày nhận** và khoảng ngày trong tên file; TO giữ **bản mới nhất** theo khóa (BR-18, BR-19a): nạp lại không nhân đôi.
- Mốc tuyệt đối "6h" chỉ là **quy ước của ERP**, ghi trong tên file; hệ thống đọc **ngày** từ tên file và không dựa vào giờ máy (hàm "hôm nay" theo `APP_TIMEZONE` chỉ dùng để cảnh báo dữ liệu cũ, BR-48).

**Còn thiếu (vì sao MỘT PHẦN).** (1) Hệ thống **không lưu giờ cut-off** (chỉ lưu ngày, `CutoffDate`; giờ nạp `ImportedAt` có nhưng không dùng để chọn bản); (2) nếu lúc 7h file tên "Cut off 07h" thì vẫn được đọc cùng C và **thay** bản 6h mà không có dòng cảnh báo riêng; (3) chưa quy định "quy ước một ngày chốt = file xuất sau cùng trước một giờ nhất định" thành quy trình văn bản. Xem Q-086.

**Nguồn.** BR-15e, BR-15a, BR-18, BR-19a, BR-38, BR-48; `database/schema/PremixTrack_V3_Schema.sql` (`UQ_SOH_Key`, `UQ_Mov_Key`, `UQ_POP_Key`, `sys_Import_Batch.CutoffDate`, `ImportedAt`); `server/src/modules/import/domain/dates.ts` (`cutoffFromFileName`: nhận mọi giờ `\d{1,2}h`); `usp_Import_OnHand.sql`; AC-SUP-04.4.

## Câu 7. Đề nghị quy trình: lấy dữ liệu mất bao lâu, xử lý bao lâu

**Trả lời ngắn (phân biệt số đo và ước lượng).**

| Công đoạn | Thời gian | Loại | Nguồn |
|---|---|---|---|
| Xuất 5 file từ D365 | Chưa đo; phụ thuộc ERP và người xuất | **Ước lượng**: vài phút (thao tác tay) | — |
| Chọn file, xem trước, bấm Ghi | Mục tiêu ≤ 20 giây cho một bộ 5 file (chủ dự án chốt 26/10/2026, thay mục tiêu 60 giây ở Q-019) | **Mục tiêu** | `docs/lich-su/tien-do-lich-su.md` mục 3m (Q-019) |
| Phân tích 5 file (đọc, kiểm cột, kiểm dòng) | 50–150 ms mỗi bộ (12 bộ mock) | **Số đo** | cùng mục 3m |
| Ghi vào CSDL (một transaction) | "Vài giây": các lần nạp của một bộ cùng giây theo `ImportedAt`; chưa có số bấm giờ trọn vòng | **Số đo thô**, chưa chính xác | cùng mục 3m |
| Tính vị thế cho 72 cặp (đọc dữ liệu từ CSDL) | Khoảng 330 ms | **Số đo** (ngày chốt 23/10/2026, login chỉ đọc) | `tien-do-lich-su.md` mục 3n |
| **Trọn vòng xem trước + ghi một bộ 5 file, lấy từ ERP** | **0,9 – 1,2 giây mỗi ngày chốt**; nạp bù 18 ngày chốt liên tục (31/10 → 17/11/2026) xong trong khoảng 20 giây, 0 lỗi, 0 cảnh báo kiểm chéo | **Số đo** (production LXC 101, 18/11/2026) | `docs/lich-su/tien-do-lich-su.md` L21 |
| Bộ nhớ khi đọc Excel | Khoảng 25–30 MiB RAM mỗi MB file nén; file thật trên máy chủ chỉ ~18 KiB; production 146,3 MiB / 1,5 GiB | **Số đo** | `tien-do-lich-su.md` L10 |

Tổng: phần **máy xử lý mất khoảng 1 giây cho một ngày chốt** (đo trên production 18/11/2026); thời gian chủ yếu nằm ở **bước người xuất file từ ERP và kiểm xem trước**.

**Còn thiếu (vì sao MỘT PHẦN).** Đã đo trọn vòng trên bản chạy thật với dữ liệu ERP giả lập (dòng in đậm ở bảng). Chưa đo với bộ file D365 thật (lớn hơn) và chưa đo thời gian xuất file từ D365 (ngoài hệ thống). Đề xuất đo ở đợt nghiệm thu 21 → 23/11/2026 rồi bổ sung bảng này. Xem Q-087.

## Câu 8. Đơn đã xử lý không bị tính trùng vào báo cáo ngày hôm sau

**Trả lời ngắn.** Có bốn lớp chặn tính trùng, mỗi lớp theo một loại đơn:

1. **Đề nghị mua đã gửi (SENT) trừ vào gợi ý mua** (BR-25a): gợi ý = max(0, lượng theo BR-25 − PO chưa giao − tổng đề nghị mua đang SENT của cặp). Gửi rồi thì hôm sau gợi ý **không** nhắc mua lại phần đó. Ở khung "Thiếu nguồn" của lưới Kế hoạch giao, cặp đã có đề nghị SENT **không hiện nữa** (BR-36d).
2. **PO đã tạo trên D365** (BR-27b): khi PO xuất hiện trong PO Pending, hệ thống **gợi ý khớp** đề nghị SENT ↔ PO theo mã đề nghị nằm trong ghi chú PO (hạng 1) hoặc theo NCC, PO mới xuất hiện (hạng 2, BR-27e); cờ `PO_MATCH_SUGGESTED` hiện ở Vị thế (BR-27f). Người dùng bấm xác nhận mới chuyển MATCHED (không tự khớp). Từ lúc PO vào PO Pending, lượng PO còn lại (`RemainingQty`, BR-19, BR-19b) tính vào "PO chưa giao", và đề nghị MATCHED **không còn bị trừ** (chỉ SENT bị trừ), nên phần hàng đó không bị đếm hai lần.
3. **TO đã tạo** (BR-19a, BR-20): TO lưu theo khóa (số TO, nguyên liệu), nạp lại chỉ cập nhật; hàng đang đi đường tính từ ngày xuất đến ngày nhận. TO "Created" chỉ là kế hoạch, không tính.
4. **Đề nghị điều chuyển** (F09, từ 16/11/2026): đề nghị đang SENT **trừ vào lượng dư của nhà máy cho** (BR-60) và **trừ vào gợi ý mua của nhà máy nhận** (BR-62); khớp TO thật theo BR-65 (cùng nguyên liệu, cùng tuyến, ngày chốt ≥ ngày tạo đề nghị, số TO chưa gắn đề nghị khác), người dùng xác nhận mới MATCHED. Đề nghị điều chuyển **không** làm đổi tồn hay vị thế; chỉ TO thật mới tính (BR-66).

**Còn thiếu (vì sao MỘT PHẦN).** (a) **Danh sách cần mua** (F08b) tính lượng thiếu từ dự phóng tới C + 28 và **không trừ** đề nghị mua SENT hay đề nghị điều chuyển SENT (BR-62, Q-081); trùng được kiểm soát bằng trạng thái CHỜ/ĐÃ CHUYỂN/BỎ của người dùng và quy tắc mỗi cặp một dòng CHỜ, **chưa tự đóng** khi đề nghị đã gửi. (b) Khớp đề nghị điều chuyển ↔ TO thật (BR-65, AC-SUP-13.7) **chưa kiểm** trên production vì cần một lần nạp file TO có TO cùng tuyến (`docs/tien-do.md` mục 3l). (c) Khớp đề nghị mua ↔ PO là gợi ý, nên nếu người dùng quên xác nhận thì đề nghị ở lại SENT và tiếp tục trừ gợi ý (hệ thống **không tự hết hạn**, BR-27a). Xem Q-088.

**Nguồn.** BR-19, BR-19a, BR-19b, BR-20, BR-25, BR-25a, BR-27a, BR-27b, BR-27e, BR-27f, BR-36d, BR-60, BR-61, BR-62, BR-65, BR-66; `USER-STORIES.md` US-SUP-07 (AC-SUP-07.1), US-SUP-13 (AC-SUP-13.5, AC-SUP-13.7), US-SUP-10; code `server/src/modules/purchase-request/domain/requestRules.ts`, `server/src/modules/transfer-request/`; `docs/open-questions.md` Q-081.

---

## Hướng mở rộng: lấy dữ liệu từ ERP giả lập (MOCK_SV) qua API

**Đã có ở `dev` (PR #155, 17/11/2026; chủ dự án duyệt AC-SUP-04.5 → .15 và Q-090 → Q-094):** nút **"Lấy từ ERP"** ở tab Bộ 5 file. Người dùng chỉ chọn ngày; server gọi địa chỉ `ERP_BASE_URL` trong `.env`, lấy 5 file, rồi **đi qua đúng `PreviewDailySetService` và `ImportDailySetService`** (cùng luồng kiểm, xem trước, ghi một transaction, BR-22, BR-38, BR-17), không có đường ghi tắt. Có chống SSRF và so SHA-256 giữa lần xem trước và lần ghi. Giải quyết phần "thủ công" của câu 1 và giảm sai lệch ở câu 6 (người dùng không còn chọn nhầm file). Nguồn: `docs/modules/M03-import.md` mục 12; `USER-STORIES.md` AC-SUP-04.8 → .15.

**Đã triển khai (18/11/2026).** MOCK_SV chạy thành container `premixtrack-erp-mock` trong LXC 101, cùng mạng Docker nội bộ với V3 (V3 gọi `http://erp-mock:4100`), không mở cổng ra ngoài, có khóa truy cập `X-API-Key` lưu trong `.env` của hai bên, RAM khoảng 34–42 MiB (trần 192 MiB). Cùng đợt có thêm **quét thư mục ngày `<ddmmyy>` ở máy chủ** (PR #158) và **kéo thả file** (PR #155): ba cách đưa dữ liệu vào đều đi qua một luồng kiểm, xem trước, ghi.

**Đã chạy thật:** V3 thiếu 18 ngày chốt (31/10 → 17/11/2026). Đối chiếu trước khi nạp: tồn On Hand ngày 30/10 trong V3 và trong ERP trùng khớp (70 dòng, tổng 828 919,375 kg), nên số liệu nối tiếp được. Nạp lần lượt theo ngày tăng dần qua "Lấy từ ERP": 18/18 ngày, mỗi ngày đủ 5 file, 0 lỗi, 0 cảnh báo kiểm chéo (BR-15d), thanh "Dữ liệu cũ" (BR-48) hết cảnh báo. Vẫn **không nối D365 thật**; đây là ERP giả lập dữ liệu mock (BR-30).

## Khi ERP mất kết nối: V3 làm việc độc lập và đồng bộ lại

**V3 đã độc lập về dữ liệu.** ERP chỉ là nơi cung cấp file ngày chốt; mọi dữ liệu đã nạp, cấu hình, đề nghị mua, đề nghị điều chuyển, kế hoạch giao, tồn bị khóa nằm trong CSDL riêng của V3 và mọi phép tính chạy trên CSDL này (BR-13).

| Tình huống | Hệ thống xử lý | Nguồn |
|---|---|---|
| Bấm "Lấy từ ERP" khi ERP không trả lời | Báo một thông báo chung (502 không kết nối được, 504 quá 15 giây), có nút thử lại, **không ghi gì** | AC-SUP-04.12 |
| Vẫn cần nạp dữ liệu trong lúc ERP lỗi | Dùng đường dự phòng: tải file lên hoặc kéo thả, hoặc chép file vào thư mục `<ddmmyy>` trên máy chủ rồi "Nạp từ thư mục"; cùng luồng kiểm, xem trước, ghi | AC-SUP-04.5 → .7, AC-SUP-04.16 → .23 |
| Các màn hình nghiệp vụ | Vẫn chạy trên ngày chốt mới nhất đã nạp; thanh "Dữ liệu cũ" báo số ngày trễ | BR-48 |
| ERP kết nối lại | **Nạp bù các ngày thiếu theo ngày tăng dần** (Movement là số lũy kế tháng nên phải theo thứ tự, BR-15a); nạp lại một ngày thay dữ liệu ngày đó, TO cập nhật theo khóa, nên chạy lại không nhân đôi. Đã làm thật 18/11/2026 (mục trên) | BR-15, BR-15c, BR-19a, BR-38 |

**Chiều ngược lại (V3 → ERP) hiện chưa có gì phải đồng bộ.** Đề nghị mua và đề nghị điều chuyển chỉ lưu trong V3; người dùng tạo PO hoặc TO trong ERP và ghi mã `PR…` hoặc `TR…` vào ghi chú; V3 nhận ra đơn đã xử lý khi nạp file ngày hôm sau (BR-27b, BR-65), nên không tính trùng (câu 8).

**Đề xuất nếu sau này V3 tạo PO, TO thẳng trên ERP (chưa làm, Q-100):** dùng **bảng hàng đợi gửi đi (outbox)** trong V3 làm vùng staging. Mỗi yêu cầu gửi ERP là một dòng trạng thái `PENDING` → `SENT` hoặc `FAILED`, ghi trong cùng transaction với thao tác nghiệp vụ; khóa chống trùng là mã `PR…`/`TR…` (ERP nhận lại cùng mã thì trả kết quả cũ, không tạo đơn thứ hai); một tác vụ định kỳ gửi các dòng còn `PENDING` khi ERP có lại, thử lại với khoảng chờ tăng dần; đối soát cuối cùng vẫn bằng file ngày hôm sau (BR-27b, BR-65). Việc này cần AC, bảng mới (migration) và chủ dự án duyệt; đặc tả hiện ghi "không kết nối D365" (mục 10), nên đề xuất làm sau ngày nộp.

