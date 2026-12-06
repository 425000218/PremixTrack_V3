# PremixTrack: theo dõi tồn kho và đặt hàng nguyên liệu premix

> Đồ án tốt nghiệp · Trường Đại học Lạc Hồng · Bản 3 (xây lại theo khung bắt buộc của giảng viên)
> Số liệu "hiện trạng" (mục 8) đếm ngày 06/12/2026 ở commit `98bcec0` (nhánh `dev`).

---

## 1. Dự án là gì

**PremixTrack là ứng dụng web giúp doanh nghiệp sản xuất thức ăn gia súc nhiều nhà máy theo dõi tồn kho và đặt hàng nguyên liệu premix** (vitamin, khoáng vi lượng, enzyme…).

Mỗi ngày người lập kế hoạch nạp vào hệ thống bộ file Excel xuất từ ERP (tồn kho, nhập xuất, PO còn mở, phiếu nhận hàng, điều chuyển) và file dự báo nhu cầu. Hệ thống tính cho từng cặp *nhà máy × nguyên liệu* còn tồn đủ dùng bao nhiêu ngày, xếp vào **bốn mức cảnh báo** (thiếu nghiêm trọng, cần chú ý, cân bằng, tồn dư), dự phóng tồn 28 ngày tới và gợi ý hành động: đặt mua, lập lịch giao, điều chuyển giữa nhà máy.

Đề tài (thuyết minh): *"Xây dựng ứng dụng web PremixTrack hỗ trợ theo dõi tồn kho và đặt hàng nguyên liệu premix cho thức ăn gia súc."* Nguồn nghiệp vụ chính là đặc tả [`docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md`](chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md); quy tắc tính toán ghi ở [`docs/domain/business-rules.md`](domain/business-rules.md) (mã `BR-xx`).

---

## 2. Giải quyết vấn đề gì

| Khó khăn hiện tại | PremixTrack giải quyết |
|---|---|
| **Tổng hợp tay.** Tồn kho và đặt hàng gom thủ công từ nhiều file Excel của ERP D365, tốn thời gian | Nạp một bộ 5 file mỗi ngày chốt; hệ thống đọc, kiểm tra từng dòng, ghi vào CSDL trong một transaction |
| **Phát hiện thiếu hụt muộn.** Không có con số "còn dùng được bao nhiêu ngày" thống nhất | Tính số ngày tồn kho theo dự báo, xếp 4 mức cảnh báo, hiện ngay trên Bảng điều khiển |
| **Khó thấy tồn dư.** Hàng tồn quá lâu không dùng không bị cảnh báo | Mức tồn dư, cờ "tồn không dùng", "dùng lệch dự báo" |
| **Đặt hàng theo cảm tính.** Không biết đặt bao nhiêu, giao khi nào | Gợi ý lượng mua, đề xuất lịch giao theo lead time nhà cung cấp, danh sách cần mua, đề nghị mua xuất Excel |
| **Hàng ở nhà máy này thiếu, nhà máy khác dư.** Không có công cụ nhìn chéo | Đề nghị điều chuyển giữa nhà máy, khớp với lệnh điều chuyển (TO) thật |
| **Dữ liệu cũ không ai biết.** Quên nạp file mà vẫn xem số cũ | Thanh cảnh báo dữ liệu cũ khi ngày chốt quá hạn |
| **Phân quyền lỏng.** Ai cũng sửa được mọi nhà máy | Vai trò và quyền động, phạm vi theo nhà máy, kiểm ở server, nhật ký mọi thao tác ghi |

Phạm vi **không làm** (non-goals, đặc tả mục 2.3): dữ liệu giá và tiền, kết nối trực tiếp D365 thật (chỉ nạp file; có ERP giả lập phục vụ demo), điều xe và tối ưu tải, trợ lý AI, BOM công thức, tự đăng ký tài khoản.

---

## 3. Chức năng

Nhóm chức năng theo đặc tả mục 4 (mã F01 → F10); phần phụ là các màn bổ sung trong quá trình làm.

| Mã | Nhóm | Chức năng chính |
|---|---|---|
| F01 | Xác thực, tài khoản, phân quyền | Đăng nhập, đăng xuất, đổi mật khẩu, làm mới phiên; quản lý tài khoản (tạo, gán nhà máy, đặt lại mật khẩu, xóa); quản lý vai trò và quyền; xem nhật ký thao tác |
| F02 | Danh mục và cấu hình | Xem nhà máy, nguyên liệu, nhà cung cấp, cặp theo dõi; sửa thuộc tính riêng (người phụ trách, lead time, tên viết tắt NCC); cấu hình chung; ngưỡng riêng theo cặp |
| F03 | Nạp dữ liệu | Nạp Master Data, bộ 5 file ngày chốt (kéo thả, chọn thư mục, hoặc lấy từ ERP giả lập), file Forecast; xem trước trước khi ghi; lịch sử nạp; cảnh báo chất lượng dữ liệu; chọn file dự báo chốt cho từng tháng |
| F04 | Vị thế tồn kho và cảnh báo (lõi) | Bảng vị thế, chi tiết cặp, dự phóng 28 ngày, nhu cầu tháng sửa tay, PO trễ hạn nhận, xuất Excel |
| F05 | Bảng điều khiển | Tổng số cặp theo mức cảnh báo, cặp khẩn, lịch giao sắp tới, ô tồn bị khóa |
| F06 | Tồn bị khóa | Khóa hàng (chờ kiểm nghiệm), mở khóa, danh sách; không khóa vượt tồn |
| F07 | Kế hoạch giao hàng | Lưới kế hoạch giao theo tuần và tháng, đối chiếu lượng đã nhận, cảnh báo vượt PO, nút "Đề xuất", chụp lịch gửi nhà cung cấp |
| F08 | Đề nghị mua | Gợi ý mua, tạo đề nghị, xuất Excel, đổi trạng thái; danh sách cần mua |
| F09 | Đề nghị điều chuyển | Đề xuất nguồn điều chuyển giữa nhà máy, tạo đề nghị, khớp với TO thật, Đồng ý tạo TO, chuyển hàng chủ động |
| F10 | Báo cáo | 5 báo cáo: Lịch nhập, Nhập theo NCC, Tiêu hao, Biến động dự báo, Theo dõi PO |
| — | Tra cứu Điều chuyển (TO) | Danh sách và chi tiết lệnh điều chuyển từ ERP, cờ TO đi đường lâu |
| — | Giao diện chung | Hai ngôn ngữ VI/EN, sáng/tối, nhận diện thương hiệu ĐH Lạc Hồng, tìm nhanh, thông báo |

### 3.1. Sơ đồ chức năng

```mermaid
flowchart TB
    PT["PremixTrack"]

    PT --> A["Người dùng và hệ thống"]
    PT --> B["Dữ liệu nguồn"]
    PT --> C["Theo dõi tồn kho"]
    PT --> D["Hành động"]
    PT --> E["Báo cáo"]

    A --> A1["F01 Đăng nhập · tài khoản<br/>vai trò · quyền"]
    A --> A2["Nhật ký thao tác"]
    A --> A3["Giao diện VI/EN<br/>sáng/tối"]

    B --> B1["F03 Nạp dữ liệu<br/>Master · bộ 5 file · Forecast"]
    B --> B2["F02 Danh mục<br/>cấu hình · ngưỡng"]
    B --> B3["Cảnh báo dữ liệu cũ"]

    C --> C1["F05 Bảng điều khiển"]
    C --> C2["F04 Vị thế tồn kho<br/>4 mức cảnh báo · dự phóng 28 ngày"]
    C --> C3["F06 Tồn bị khóa"]
    C --> C4["Tra cứu điều chuyển TO"]

    D --> D1["F07 Kế hoạch giao hàng<br/>đề xuất lịch"]
    D --> D2["F08 Đề nghị mua<br/>danh sách cần mua"]
    D --> D3["F09 Đề nghị điều chuyển<br/>khớp và tạo TO"]

    E --> E1["F10 Báo cáo R1 → R5"]
```

### 3.2. User flow chính

Luồng làm việc hằng ngày (đặc tả 6.1), rút từ [`docs/flows/USER-FLOWS.md`](flows/USER-FLOWS.md) (20 luồng UF-01 → UF-20):

```mermaid
flowchart TD
    A([Đăng nhập]) --> B["Nạp dữ liệu: chọn bộ 5 file<br/>của ngày chốt C = D − 1"]
    B --> C["Xem trước: server đọc và kiểm,<br/>chưa ghi gì"]
    C --> D{"Có lỗi chặn ghi?"}
    D -- "Có" --> E["Hiện bảng lỗi theo dòng"] --> B
    D -- "Không" --> F["Ghi: một transaction,<br/>lưu file gốc, ghi nhật ký"]
    F --> G["Bảng điều khiển:<br/>số cặp theo 4 mức, cặp khẩn"]
    G --> H["Bảng vị thế → chi tiết cặp:<br/>dự phóng, PO, hàng đi đường"]
    H --> I{"Cặp thiếu hoặc dư?"}
    I -- "Thiếu" --> J["Đề nghị mua<br/>hoặc đề nghị điều chuyển"]
    I -- "Có PO sắp giao" --> K["Lập lịch giao tuần<br/>nút Đề xuất"]
    I -- "Lô chờ kiểm nghiệm" --> L["Khóa hàng"]
    I -- "Biết sản lượng đổi" --> M["Sửa nhu cầu tháng"]
    J --> N["Xuất Excel gửi Purchaser"]
    K --> O["Chụp lịch gửi nhà cung cấp"]
    N --> P([Hôm sau nạp bộ file mới])
    O --> P
    L --> P
    M --> P
    B -. "cuối tuần" .-> Q["Nạp file Forecast mới"] -.-> B
```

Luồng Đề nghị điều chuyển (UF-17, UF-18; quy tắc `BR-60` → `BR-70` ở `business-rules.md`):

```mermaid
flowchart TD
    A(["Chi tiết cặp đang thiếu<br/>hoặc tab Đề nghị điều chuyển"]) --> B{"Có quyền tạo<br/>và phạm vi tất cả nhà máy?"}
    B -- "Không" --> C["Chỉ xem đề nghị của nhà máy mình"]
    B -- "Có" --> D["Server tính nhà máy nào dư,<br/>nhà máy nhận thiếu bao nhiêu"]
    D --> E["Chọn nhà máy cho, sửa số kg,<br/>ngày cần"]
    E --> F{"Hợp lệ?<br/>số kg ≤ lượng dư"}
    F -- "Không" --> G["400 kèm số kg tối đa"] --> E
    F -- "Có" --> H["Tạo đề nghị trạng thái SENT<br/>(gợi ý mua của nhà máy nhận giảm)"]
    H --> I["Đồng ý: tạo TO<br/>(ghi sang ERP giả lập)"]
    H --> J["Hoặc xuất Excel<br/>gửi người tạo TO"]
    I --> K["Khớp với TO thật khi nạp file TO"]
    J --> K
    K --> L([MATCHED: theo dõi TO đi đường, đã nhận])
```

Các sơ đồ Mermaid ở file này đã qua `mermaid.parse` (mermaid 11.4.1, chạy ngày 06/12/2026); xem bằng tiện ích Mermaid của VS Code hoặc <https://mermaid.live>.

---

## 4. Công nghệ

| Phần | Công nghệ | Dùng để |
|---|---|---|
| **Backend** | NestJS 12, TypeScript, Node.js ≥ 24 | API REST `/api/v1`, nghiệp vụ, Guard quyền, Swagger tại `/api/docs` |
| **Cơ sở dữ liệu** | Microsoft SQL Server 2019+ (mức tương thích 150), collation `Vietnamese_100_CI_AS_SC_UTF8` | Lưu dữ liệu; **mọi thao tác qua stored procedure** `usp_<Module>_<HànhĐộng>` |
| **Truy cập dữ liệu** | TypeORM (giữ kết nối), `mssql` (gọi SP, table-valued parameter) | Repository gọi `EXEC dbo.usp_...`, khai kiểu tham số |
| **Xác thực** | JWT (HS256, 15 phút) + refresh token trong cookie HttpOnly, `bcryptjs`, Helmet | Đăng nhập, giữ phiên |
| **Đọc/ghi Excel** | `xlsx` (SheetJS) | Nạp file ERP, xuất đề nghị mua, vị thế |
| **Kiểm dữ liệu** | `class-validator`, `class-transformer` | DTO ở Controller |
| **Frontend** | React 19, Vite, TypeScript, React Router 7 | Giao diện một trang (SPA) |
| **Giao diện** | Tailwind CSS 4, lucide-react, Recharts | Style, biểu tượng, biểu đồ |
| **Kiểm thử** | Vitest, Supertest, oxlint, Prettier | Test domain, API, SP; lint |
| **Đóng gói, triển khai** | Docker (`Dockerfile`, `docker-compose.yml`), GitHub Actions | Một image chạy cả API và giao diện; CI chạy build, test, quét bí mật |

Danh sách thư viện được duyệt: [`docs/chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md`](chuyen-giao/DANH-SACH-CONG-NGHE-XIN-DUYET.md). Khung bắt buộc của giảng viên: NestJS + SQL Server 2019 (TypeORM) + stored procedure + `TRY…CATCH` và transaction trong thủ tục + Tailwind + Clean Architecture (`.skill/Architechture.md`).

### 4.1. Sơ đồ kiến trúc

```mermaid
flowchart LR
    U(["Người dùng<br/>trình duyệt"])
    subgraph FE["client/ — React 19 + Tailwind 4"]
        P["Màn hình, hộp thoại"]
        AP["api/ — gọi /api/v1, làm mới phiên"]
        P --> AP
    end
    subgraph BE["server/ — NestJS"]
        CT["Lớp 1 Controller<br/>route · DTO · Guard quyền"]
        SV["Lớp 2 Service<br/>use case + domain (hàm thuần)"]
        RP["Lớp 3 Repository<br/>ProcedureService"]
        CT --> SV --> RP
    end
    DB[("SQL Server 2019+<br/>PremixTrack_V3<br/>28 bảng · 97 stored procedure")]
    X["File Excel từ ERP<br/>(Master, 5 file ngày chốt, Forecast)"]
    U --> P
    AP -- "HTTPS /api/v1 (JWT)" --> CT
    RP -- "EXEC dbo.usp_..." --> DB
    X -- "tải lên / thư mục / ERP giả lập" --> CT
```

Chi tiết từng lớp và đường đi của một request: [`CAU-TRUC-MA-NGUON.md`](CAU-TRUC-MA-NGUON.md).

---

## 5. Cơ sở dữ liệu (tóm tắt)

28 bảng chia bốn nhóm theo tiền tố; từ điển từng cột, ràng buộc, chỉ mục và 97 stored procedure ở [`THIET-KE-CSDL.md`](THIET-KE-CSDL.md).

| Nhóm | Số bảng | Bảng | Vai trò |
|---|---|---|---|
| `dim_` danh mục | 5 | `dim_Factory`, `dim_Material`, `dim_Supplier`, `dim_Factory_Material`, `dim_Material_Substitution` | Nhà máy, nguyên liệu, nhà cung cấp, cặp theo dõi, nguyên liệu thay thế (chưa dùng) |
| `fact_` giao dịch | 12 | `fact_Inventory_SOH`, `fact_Demand_Forecast`, `fact_Inventory_Movement`, `fact_PO_Pending`, `fact_PO_Receipt`, `fact_Internal_Transfer`, `fact_Inventory_Block`, `fact_Delivery_Plan`, `fact_Purchase_Request`, `fact_Demand_Override`, `fact_Purchase_Need`, `fact_Transfer_Request` | Tồn, dự báo, nhập xuất, PO, phiếu nhận, điều chuyển, lệnh khóa, kế hoạch giao, đề nghị |
| `cfg_` cấu hình | 3 | `cfg_System`, `cfg_Stock_Threshold`, `cfg_Forecast_Selection` | Tham số chung (một dòng), ngưỡng theo cặp, file dự báo chốt |
| `sys_` hệ thống | 8 | `sys_Role`, `sys_Role_Permission`, `sys_User`, `sys_User_Factory`, `sys_Import_Batch`, `sys_Data_Quality_Issue`, `sys_Audit_Log`, `sys_Refresh_Token` | Vai trò, quyền, tài khoản, lịch sử nạp, chất lượng dữ liệu, nhật ký, refresh token |

ERD rút gọn (chỉ các bảng chính và quan hệ khóa ngoại tiêu biểu; ERD đầy đủ ở [`database/schema/PremixTrack_V3_ERD.mermaid`](../database/schema/PremixTrack_V3_ERD.mermaid)):

```mermaid
erDiagram
    dim_Factory ||--o{ dim_Factory_Material : "theo dõi"
    dim_Material ||--o{ dim_Factory_Material : "theo dõi"
    dim_Factory ||--o{ fact_Inventory_SOH : "tồn"
    dim_Material ||--o{ fact_Inventory_SOH : "tồn"
    dim_Factory ||--o{ fact_Demand_Forecast : "dự báo"
    dim_Material ||--o{ fact_Demand_Forecast : "dự báo"
    dim_Supplier ||--o{ fact_PO_Pending : "PO còn mở"
    dim_Material ||--o{ fact_PO_Pending : "PO còn mở"
    dim_Factory ||--o{ fact_Delivery_Plan : "kế hoạch giao"
    dim_Supplier ||--o{ fact_Delivery_Plan : "kế hoạch giao"
    dim_Factory ||--o{ fact_Inventory_Block : "khóa hàng"
    dim_Factory ||--o{ fact_Purchase_Request : "đề nghị mua"
    dim_Factory ||--o{ fact_Transfer_Request : "đề nghị điều chuyển"
    sys_Import_Batch ||--o{ fact_Inventory_SOH : "lần nạp"
    sys_Import_Batch ||--o{ fact_PO_Pending : "lần nạp"
    sys_Import_Batch ||--o{ sys_Data_Quality_Issue : "cảnh báo"
    sys_Role ||--o{ sys_User : "vai trò"
    sys_Role ||--o{ sys_Role_Permission : "quyền"
    sys_User ||--o{ sys_User_Factory : "phạm vi"
    dim_Factory ||--o{ sys_User_Factory : "phạm vi"
    sys_User ||--o{ sys_Audit_Log : "thao tác"
```

Nguyên tắc nổi bật: mọi lượng tính bằng kg (`*QtyKg`, số nguyên); **không lưu giá trị tính được** (công thức nằm ở `domain/` của server, một nơi duy nhất); dữ liệu theo **ngày chốt** `C = D − 1`; mỗi file nạp là một lần nạp (`sys_Import_Batch`) để truy vết và nạp lại.

---

## 6. Vai trò và quyền

Bốn vai trò khởi tạo; vai trò và quyền lưu ở CSDL nên ADMIN tạo thêm hoặc sửa được trên màn **Phân quyền**. Danh mục **36 mã quyền** nằm ở code (`server/src/modules/auth/domain/permissions.ts`); ma trận đầy đủ, ý nghĩa từng mã: [`docs/domain/roles-permissions.md`](domain/roles-permissions.md).

| Vai trò | Ai | Phạm vi nhà máy | Làm được (tóm tắt) |
|---|---|---|---|
| `ADMIN` | Quản trị hệ thống | Tất cả | Luôn có mọi quyền: tài khoản, vai trò, cấu hình, nạp dữ liệu, mọi thao tác nghiệp vụ |
| `PLANNER` | Người lập kế hoạch, mua hàng | Tất cả | Nạp dữ liệu, vị thế, kế hoạch giao, đề nghị mua, điều chuyển, khóa hàng, báo cáo |
| `FACTORY` | Người dùng tại nhà máy | Chỉ nhà máy được gán | Xem và khóa hàng, lập kế hoạch giao, sửa nhu cầu cho nhà máy mình |
| `VIEWER` | Ban quản lý, chỉ xem | Tất cả | Chỉ xem Bảng điều khiển, vị thế, kế hoạch, báo cáo |

Cả quyền lẫn phạm vi nhà máy đều **kiểm ở server mỗi request** (quyền đọc từ CSDL, mặc định từ chối); giao diện chỉ ẩn nút. Quyền cấp hoặc gán không được vượt quyền của người thao tác (chặn tự nâng quyền).

---

## 7. Cách đọc tiếp

| Bạn muốn | Đọc |
|---|---|
| Cài và chạy hệ thống từ mã nguồn | [`README.md`](../README.md) |
| Hiểu thư mục, các lớp, danh sách route API | [`CAU-TRUC-MA-NGUON.md`](CAU-TRUC-MA-NGUON.md) |
| Hiểu bảng, cột, stored procedure | [`THIET-KE-CSDL.md`](THIET-KE-CSDL.md) |
| Dữ liệu mẫu để dùng thử | [`database/sample/README.md`](../database/sample/README.md) |
| Nghiệp vụ và quy tắc tính | `docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md`, `docs/domain/business-rules.md` |
| User Story, tiêu chí chấp nhận (AC), truy vết AC → test | `docs/chuyen-giao/USER-STORIES.md`, `docs/chuyen-giao/TRUY-VET-AC.md` |
| Tiến độ và việc còn lại | `docs/tien-do.md` |

---

## 8. Hiện trạng (06/12/2026, commit `98bcec0`)

| Mục | Giá trị | Cách đếm |
|---|---|---|
| Bảng CSDL | **28** (dim 5, sys 8, cfg 3, fact 12), 264 cột, 62 khóa ngoại, 77 CHECK, 21 UNIQUE | `node database/scripts/gen-data-dictionary.mjs`, khớp `database/baseline.json` |
| Stored procedure | **97** `usp_*` ở 24 thư mục, cộng 17 kiểu bảng (TVP) | đếm file trong `database/procedures/` |
| Module backend | **16** trong `server/src/modules/` | thư mục |
| Route API | **99** (tiền tố `/api/v1`) | quét decorator `@Controller`, `@Get/@Post/@Put/@Patch/@Delete` |
| Mã quyền | 36 | `server/src/modules/auth/domain/permissions.ts` |
| Màn hình giao diện | 16 trang `*Page.tsx`, 269 file `.ts/.tsx` trong `client/src` | đếm file |
| Test tự động (`npm test` ở `server/`) | **5474 ca đạt**, 219 file (189 unit + 30 e2e), chạy 06/12/2026 | `npm test`, không cần SQL Server |
| Test trên SQL Server thật (`npm run test:db`) | 30 file; lần chạy gần nhất ghi trong `docs/tien-do.md` là 408 ca đạt, 1 bỏ qua (25/11/2026) | **không chạy lại** trong phiên soạn tài liệu này (`NOT_RUN`, cần SQL Server) |
| Build | `npm run build` (server `nest build`, client `tsc -b && vite build`) qua ngày 06/12/2026 | — |
| Tài liệu yêu cầu | 55 User Story, 20 User Flow, 15 Gói module (M01 → M15) | `docs/chuyen-giao/USER-STORIES.md`, `docs/flows/`, `docs/modules/` |
| Lịch sử | 778 commit trên `dev`; Pull Request gộp gần nhất là #310 | `git log` |

**Triển khai (production):** bản chạy công khai tại <https://premixv3.dangbacnam.site>, đóng gói bằng Docker và triển khai bằng workflow GitHub Actions chạy tay (`.github/workflows/deploy.yml`, tài liệu vận hành `docs/operations/deploy.md`). Ngày 06/12/2026 địa chỉ này trả HTTP 302 cho yêu cầu chưa xác thực (không đăng nhập được từ phiên soạn tài liệu), nên tình trạng chạy ghi theo `docs/tien-do.md`, không phải kiểm trực tiếp lúc viết.

**Việc chưa xong, giới hạn đã biết:** danh sách câu hỏi chờ giảng viên xác nhận và việc nhỏ chờ gộp ở `docs/tien-do.md` mục 3l, 4 và `docs/open-questions.md`; nguyên liệu thay thế (`dim_Material_Substitution`) có bảng nhưng chưa có chức năng (đặc tả 2.2).
