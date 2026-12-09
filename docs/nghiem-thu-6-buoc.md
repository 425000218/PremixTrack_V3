# Nghiệm thu quy trình 6 bước — PremixTrack V3

Phiên bản: 1.0 · Ngày: 26/10/2026 (WP8). **Đã duyệt ngày 26/10/2026 (chủ dự án).** · Chỉ tài liệu. Nguồn tiêu chí: PDF `docs/references/6 bước triển khai dự án phần mềm.pdf` (trang Nghiệm thu) (tài liệu giảng viên, chỉ có ở máy chủ dự án, không có trong repo), đặc tả Phụ lục E.4, `Hướng dẫn Dự Án Web-APP.md` mục 5.4 (tài liệu giảng viên, không có trong repo). Kết quả: PASS, FAIL, `NOT_RUN` (kèm lý do). Chủ dự án duyệt ở mục 5.

## 1. Checklist 5 mục của PDF

| # | Tiêu chí của PDF | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | Ý tưởng và phạm vi: 4 thành tố rõ ràng, đã đánh giá 3 góc khả thi | PASS | Đặc tả mục 1 (4 thành tố), 1.1 (3 góc, kết quả có số đo: ≤ 20 giây, 10 người, Q-019); `docs/SRS.md` mục 1 |
| 2 | Bảng Actor: tối thiểu 2-3 tác nhân, phân rõ Primary và Secondary | PASS | `USER-STORIES.md` mục I: 4 Primary (ADMIN, PLANNER, FACTORY, VIEWER), 3 Secondary (ERP D365, bộ phận lập Forecast, bộ phận mua hàng), mỗi Secondary gắn story và quyền (WP2) |
| 3 | User Stories và AC: đúng mẫu "As a… I want to… So that…"; 100% kèm Given-When-Then (Happy và Error) | PASS, có ngoại lệ ghi nhận | 26 story, 95 AC, mọi story có ít nhất 1 Happy và 1 Error/Security/Edge (`USER-STORIES.md` mục V). Ngoại lệ: PLANNER 10 story (vượt "3 đến 5 mỗi actor" vì nhiều chức năng), VIEWER 3, ADMIN 5, FACTORY 4 |
| 4 | User Flow: ít nhất 2 sơ đồ luồng chính ký hiệu đúng, có rẽ nhánh và vòng lặp lỗi | PASS | 13 flow (5 ở đặc tả mục 6, 8 ở `docs/flows/USER-FLOWS.md`); 9 sơ đồ mới qua `mermaid.parse` (WP4). Chưa kiểm cú pháp 5 sơ đồ cũ và chưa xem đồ họa bằng mắt: `NOT_RUN` |
| 5 | Module và Vibe Coding: mô tả I-P-O chi tiết; đã chạy thử code AI sinh ra khớp AC | PASS phần I-P-O; `NOT_RUN` phần chạy thử | 11 Gói module có I-P-O kèm mã HTTP (`docs/modules/`); `PROMPT-MAU.md` có mẫu 3 lệnh. Chạy thử code AI khớp AC: sẽ làm ở bước 5a (chưa code) — đã dùng thay thế đối chiếu ngược trên M11 (`SAN-SANG-CODE.md` mục 2) |

## 2. Chuẩn E.4 (mỗi module nhỏ phải nộp gì)

E.4 áp cho **mỗi module khi code**. Với bộ tài liệu này, chỉ kiểm mục 1 (tài liệu) và chuẩn bị mục còn lại.

| # | Mục E.4 | Kết quả | Ghi chú |
|---|---|---|---|
| 1 | User Story (3–5/actor), AC Given-When-Then, I-P-O, User Flow luồng chính | PASS | Mục 1 trên |
| 2 | Stored procedure có TRY/CATCH, migration khi đổi schema | Không áp dụng (gói tài liệu) | Danh sách SP đã có và dự kiến: `docs/modules/M*.md` mục 4 |
| 3 | Controller + DTO, Guard quyền, gói phản hồi | Không áp dụng | Quyền: Gói module mục 5 |
| 4 | Danh sách phân trang, sắp xếp, lọc, tìm (API và giao diện) | PASS (đã nêu trong Gói module mục 6); F07 lưới không phân trang cần hỏi giảng viên | Đặc tả E.2 |
| 5 | Audit log | PASS (đã nêu mục 7 mỗi gói) | `M09-audit.md` |
| 6 | Swagger | PASS (đã nêu mục 8 mỗi gói; route chưa code là dự kiến) | |
| 7 | Test: Domain, API, CSDL | PASS (đã nêu mục 9 mỗi gói; AC → test ở `TRUY-VET-AC.md`) | 23 AC đã có test thật, 15 có test domain, 57 chưa |
| 8 | Bàn giao: AC kèm bằng chứng, lệnh, `NOT_RUN`, docs | PASS (mẫu `verify-change` đã sửa ở WP7) | |

## 3. Hướng dẫn Dự Án Web-APP mục 5.4 (kiểm bộ docs trước khi giao code)

| # | Đối chiếu | Kết quả | Bằng chứng |
|---|---|---|---|
| 1 | Mỗi yêu cầu trong phạm vi có đặc tả tiếp nhận, hoặc có lý do hoãn | PASS | Phạm vi đặc tả 2.1; hoãn: Hybrid (Q16), kéo thả lịch và xuất Excel gửi NCC (Q-021 mục D), F08b (`PROPOSED`) |
| 2 | Mỗi feature có người dùng, đầu vào, luồng, quyền, kết quả, cách nghiệm thu | PASS | Gói module (người dùng, I-P-O, flow, quyền, test) |
| 3 | Dữ liệu, API, giao diện khớp cùng tên, trạng thái, đơn vị, quy tắc | PASS có điều kiện | Đối chiếu `transfer.view` (Q-020, đã sửa); tên route chưa code là dự kiến; `usp_` tiền tố thống nhất |
| 4 | Quyết định chưa chốt nhìn thấy được, không lọt thành hành vi đã duyệt | PASS | Nhãn `PROPOSED`, `NEEDS_CONFIRMATION` giữ ở story, BR, Gói module; `SAN-SANG-CODE.md` mục 3 liệt kê |
| 5 | Task truy về feature và AC | PASS | `TRUY-VET-AC.md`, mục 4 dưới đây |
| 6 | Không ghi "đã có" khi chưa tồn tại (lệnh, đường dẫn, thư viện) | PASS, 2 ghi chú | Đã kiểm mọi đường dẫn `docs/…`, `server/…`, `database/…`, `.claude/…` trong file mới: tồn tại, trừ `docs/plans/TASK-xxx-plan.md` (mẫu tên) và `docs/MOCK_DT/USER-STORIES.md` (nguồn nháp cục bộ, bị `.gitignore`); tên test trong Gói module đã sửa theo đúng file |

## 4. Bảng truy vết story → AC → flow → module → SP → test → trạng thái

Cột "Test": số AC theo `TRUY-VET-AC.md` — T = có test thật, D = chỉ có test domain, — = chưa có test. SP: `đã có` hoặc `dự kiến` (E.2).

| Story | AC | Flow | Module | SP | Test (T/D/—) | Trạng thái |
|---|---|---|---|---|---|---|
| ALL-01 | 1.1 → 1.4 | UF-01 | M01 | `usp_Auth_GetUserForLogin`, `usp_Auth_GetCurrentUser` (đã có) | 4 T | ĐÃ CÓ |
| ALL-02 | 2.1 → 2.3 | — (đơn bước) | M01 | `usp_Auth_ChangePassword` (đã có) | 3 T | ĐÃ CÓ |
| POS-01 | 1.1 → 1.5 | UF-09 | M04 | `usp_Position_LoadSnapshot`, `_ListSnapshotDates` (dự kiến) | 2 D, 3 — | CHƯA LÀM (bước 6) |
| POS-02 | 2.1, 2.2 | UF-11a | M11 | `usp_DataFreshness_Get` (đã có) | 2 T | ĐÃ CÓ (BR-48) |
| POS-02 | 2.3, 2.4 | UF-09 | M04 | (dự kiến, bước 12) | 1 D, 1 — | CHƯA LÀM |
| ADM-01 | 1.1 → 1.4 | UF-10 | M01 | `usp_User_*` (đã có) | 4 T | ĐÃ CÓ |
| ADM-02 | 2.1 → 2.3 | UF-10 | M01 | `usp_User_Update`, `_Delete` (đã có) | 3 T | ĐÃ CÓ |
| ADM-03 | 3.1 → 3.4 | — (chỉ đọc) | M09 | `usp_Audit_List` (dự kiến) | 4 — | ĐÃ CÓ (bước 14) |
| ADM-04 | 4.1 → 4.5 | UF-12 | M01 | `usp_Role_*` (dự kiến) | 5 — | ĐÃ CÓ (bước 14) |
| ADM-05 | 5.1 → 5.5 | UF-13 | M02 | `usp_Config_*`, `usp_Material_UpdateAttributes`, `usp_Supplier_UpdateLeadTime` (dự kiến) | 5 — | CHƯA LÀM (bước 9) |
| SUP-01 | 1.1 → 1.3 | UF-06 | M03 | `usp_Import_MasterData`, `_FindByChecksum` (đã có) | 3 T | ĐÃ CÓ |
| SUP-02 | 2.1 → 2.3 | UF-13 | M02 | `usp_FactoryMaterial_SetTracking` (dự kiến) | 3 — | CHƯA LÀM (5a, bước 9) |
| SUP-03 | 3.1, 3.2 | UF-07 | M03 | `usp_Import_Forecast` (dự kiến) | 2 — | CHƯA LÀM (bước 5) |
| SUP-04 | 4.1 → 4.4 | UF-02, UF-11b | M03 | `usp_Import_*` 5 file (dự kiến) | 4 — | CHƯA LÀM (bước 5) |
| SUP-05 | 5.1 → 5.3 | UF-03 | M07 | dùng `usp_Position_LoadSnapshot` | 3 D | ĐÃ LÀM (bước 13, 27/10/2026; Q-025: "PO bổ sung sau", BR-36d để sau) |
| SUP-06 | 6.1 → 6.3 | UF-03 | M07 | `usp_DeliveryPlan_*` (dự kiến) | 1 D, 2 — | CHƯA LÀM (bước 10) |
| SUP-07 | 7.1 → 7.4 | UF-08 | M08 | `usp_PurchaseRequest_*` (dự kiến) | 3 D, 1 — | CHƯA LÀM (bước 11) |
| SUP-08 | 8.1 → 8.3 | — (chỉ đọc) | M03 | `usp_Import_ListBatches`, `_ListIssues` (dự kiến) | 3 — | CHƯA LÀM (bước 5) |
| SUP-09 | 9.1 → 9.3 | UF-13 | M02 | `usp_Threshold_*` (dự kiến) | 3 — | CHƯA LÀM (bước 9) |
| SUP-10 | 10.1 → 10.3 | — (`PROPOSED`) | M08 | `usp_PurchaseNeed_*` (dự kiến) | 3 — | CHƯA LÀM (bước 15, `PROPOSED`) |
| LOC-01 | 1.1 → 1.5 | UF-03 | M07 | `usp_DeliveryPlan_*` (dự kiến) | 2 D, 3 — | CHƯA LÀM (5a, bước 10) |
| LOC-02 | 2.1 → 2.5 | UF-04 | M06 | `usp_Block_*` (dự kiến) | 3 D, 2 — | CHƯA LÀM (bước 8) |
| LOC-03 | 3.1 → 3.5 | UF-09 | M04 | `usp_DemandOverride_*` (dự kiến) | 5 — | CHƯA LÀM (5a, bước 12) |
| LOC-04 | 4.1 → 4.4 | UF-05 | M10 | `usp_Transfer_List`, `_GetByNumber` (đã có) | 4 T | ĐÃ CÓ |
| VIE-01 | 1.1 → 1.4 | UF-09 | M05 | dùng `usp_Position_LoadSnapshot`, `usp_Import_GetLatest` (dự kiến) | 4 — | CHƯA LÀM (bước 7) |
| VIE-02 | 2.1, 2.2 | UF-09 | M04 | như POS-01 | 2 — | CHƯA LÀM (bước 6) |
| VIE-03 | 3.1, 3.2 | UF-03, UF-04, UF-05 | M06, M07, M10 | `usp_Block_List`, `usp_DeliveryPlan_GetWeek` (dự kiến); `usp_Transfer_*` (đã có) | 2 — (phần TO đã có test, tính ở LOC-04) | ĐÃ CÓ phần TO; còn lại CHƯA LÀM |

Kiểm tổng: số AC cột "Test" của các dòng theo bảng này cộng đúng bằng `TRUY-VET-AC.md` (23 T, 15 D, 57 —; riêng VIE-03.1 tính ở mục 3 của `TRUY-VET-AC.md`).

## 5. Việc `NOT_RUN` và việc cần chủ dự án

| Việc | Lý do | Ai |
|---|---|---|
| Xem đồ họa các sơ đồ Mermaid; kiểm cú pháp 5 sơ đồ ở đặc tả mục 6 | Chưa có bộ kiểm trong CI; WP4 chỉ kiểm cú pháp 9 sơ đồ mới | Chủ dự án mở thử, hoặc agent kiểm ở phiên sau |
| Đo thật nạp ≤ 20 giây, 10 người đồng thời | Chưa có bộ file thật | Khi nạp bộ 5 file thật (bước 5) |
| ~~Duyệt Gói module~~ | **Đã duyệt 26/10/2026** (dòng "Đã duyệt ngày …" ở đầu mỗi gói) | Xong |
| ~~Duyệt `SRS.md`, bảng truy vết, flow~~ | **Đã duyệt 26/10/2026** | Xong |
| Thời gian dự phòng debug (Q-019 phần còn lại) | Chưa có số | **Chủ dự án** |
| Q-003 (chống ghi đè lưới), Q-004 (mức kiểm chéo), hỏi giảng viên về lưới không phân trang | Chặn bước 10 và ảnh hưởng bước 5 | **Chủ dự án**, **giảng viên** |
| ~~Tên tham số `confirmDeactivate` và khóa JSON nhật ký~~ | **Đã chốt 26/10/2026** (BR-52, BR-53) | Xong |

## 6. Module sẵn sàng code và thứ tự đề xuất

Theo `docs/modules/SAN-SANG-CODE.md` mục 3: điều kiện 1 → 4 đạt cho các module dưới đây, **chỉ còn điều kiện 5 (duyệt)** trừ ghi chú. Chưa code gì cho tới khi chủ dự án duyệt.

| Thứ tự | Module, bước | Ghi chú |
|---|---|---|
| 1 | **5a** — ma trận quyền, `audit.view`, BR-52, BR-53 | Làm trước F04, F05 (Q16); chốt tên tham số và khóa JSON |
| 2 | F03b (M03, bước 5) | Q-004 làm theo (a) nếu chưa chốt |
| 3 | F04a (M04, bước 6) | Sau 5a và bước 5 |
| 4 | F05 (M05, bước 7), F06 (M06, bước 8) | Sau bước 6, đổi thứ tự được |
| 5 | F08 (M08, bước 11), F02b (M02, bước 9), F04b (M04, bước 12) | Sau bước 6 |
| 6 | F07 (M07, bước 10) | **Chờ Q-003**, hỏi giảng viên về lưới không phân trang |
| 7 | F04c (bước 13), F01c và M09 xem nhật ký (bước 14) | F04c sau F07 |
| 8 | F08b (bước 15) | `PROPOSED`; cắt đầu tiên khi trễ |

Rủi ro thời gian: còn khoảng 14 ngày đến đóng băng code (09/11/2026), mà có 12 bước. Cắt theo E.3 từ cuối bảng (F08b, rồi F04c, rồi phần giao diện F01c) nếu trễ. Đây là đề xuất; chủ dự án quyết thứ tự cuối.
