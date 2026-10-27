# Báo cáo bước 0 — F08b Danh sách cần mua (bước 15, M08)

Ngày 27/10/2026 · Nhánh `feat/b18-danh-sach-can-mua` (cắt từ `dev` @ `6593d80`) · **Chưa code, chưa commit, chưa mở PR.** Chỉ đọc tài liệu và code; không chạm SQL Server.

## 0. Kết luận ngắn

- **F08b chưa đủ điều kiện sẵn sàng code (thiếu 3 trên 5 điều kiện).** Dừng chờ chủ dự án.
- **Khuyến nghị: LÀM, nhưng sau 09/11 như kế hoạch và là việc đầu tiên bị cắt.** Phần lớn nền đã có (F08, F04c); phần còn lại nhỏ và rõ (1 bảng, 3 SP, 3 endpoint, 1 tab, nối 1 nút), ước 1 ngày làm việc. Cắt không làm mất thứ gì đang chạy: nút "Đưa vào danh sách cần mua" đã tắt sẵn có chú thích.
- **Có 2 mâu thuẫn tài liệu cần chủ dự án quyết (Q-027, Q-028, đã ghi vào `open-questions.md`).** Mâu thuẫn quan trọng nhất: *lượng thiếu* trên khung "thiếu nguồn" hiện tại **không phải** lượng mà AC-SUP-10.1 đòi lưu (mục 3).

## 1. Điều kiện sẵn sàng code (AGENTS.md "Bắt đầu") và ai chốt

| # | Điều kiện | Hiện trạng | Ai chốt |
|---|---|---|---|
| 1 | Gói module đủ 10 mục | Có `M08` đủ 10 mục, nhưng phần F08b còn `PROPOSED` (mục 3 dòng 6, mục 4, mục 5) và mục 2 ghi "chưa có flow" | Chủ dự án duyệt phần F08b; agent soạn flow UF-14 sau khi duyệt |
| 2 | AC có mã, trỏ được BR và quyền | `AC-SUP-10.1 → .3` có mã; **không trỏ BR nào** (nguồn chỉ là đặc tả 5.9; BR-34, BR-35, BR-36 là nơi định nghĩa lượng thiếu); quyền `PROPOSED`. `TRUY-VET-AC.md` dòng 120: "chỉ viết khi chủ dự án chốt" | Chủ dự án chốt Q-027; agent bổ sung liên kết BR sau đó |
| 3 | Không còn `NEEDS_CONFIRMATION` chặn | Chưa có Q-xxx cho F08b. Nay mở **Q-027** (lượng thiếu) và **Q-028** (quyền, tên bảng, mã trạng thái). Q-025 (a) không chặn: F08b khác BR-36d (xem mục 3.3) | Chủ dự án |
| 4 | Mã quyền đã có trong ma trận | **Thiếu** `purchase-need.view`, `purchase-need.edit` (ma trận hiện 29 mã, 54 dòng) | Chủ dự án chốt vai trò nào có mã nào |
| 5 | Chủ dự án duyệt Gói module | M08 duyệt 26/10/2026 **nhưng** `PROPOSED` ở phần F08b và US-SUP-10 `PROPOSED`; `SAN-SANG-CODE.md` dòng 47 ghi "Chưa: chờ chốt" | Chủ dự án (dòng "đã duyệt ngày …" riêng cho F08b) |

Thêm: bảng mới phải qua skill `change-database` (migration, ERD, `baseline.json`, G2), và PR đổi schema/SP chỉ merge sau khi chủ dự án sao lưu, chạy migration + SP, `npm run test:db`.

## 2. Thiết kế tối thiểu đề xuất (bám đặc tả 5.9, không vượt 2.3 non-goals)

Nguyên tắc: **không tự tạo đề nghị mua, không nối sang F08** (đặc tả 5.9 dòng "Chưa làm", AC-SUP-05.2). ĐÃ CHUYỂN chỉ là nhãn người dùng đặt tay.

### 2.1 Bảng mới `dbo.fact_Purchase_Need` (migration `004_fact_Purchase_Need.sql` + schema + ERD + baseline)

| Cột | Kiểu | Ràng buộc | Ghi chú |
|---|---|---|---|
| `NeedID` | `INT IDENTITY(1,1)` | NOT NULL, `PK_fact_Purchase_Need` | |
| `FactoryID` | `INT` | NOT NULL | |
| `MaterialID` | `INT` | NOT NULL | cặp (FactoryID, MaterialID) → FK tới `dim_Factory_Material` như `fact_Demand_Override` |
| `SnapshotDate` | `DATE` | NOT NULL | **Thêm ngoài danh sách cột của 5.9**: ngày chốt dùng để tính lượng thiếu; không có thì danh sách xem lại sau vài ngày không biết số thiếu tính theo dữ liệu nào. Chủ dự án có thể bỏ. |
| `ShortageKg` | `DECIMAL(18,0)` | NOT NULL, `CK_Need_Qty CHECK (ShortageKg > 0)` | kg nguyên như `RequestedQtyKg`; domain trả kg, làm tròn lên ở service |
| `NeedStatus` | `NVARCHAR(10)` | NOT NULL, `DF_Need_Status DEFAULT N'WAITING'`, `CK_Need_Status CHECK (NeedStatus IN (N'WAITING', N'CONVERTED', N'DROPPED'))` | CHỜ / ĐÃ CHUYỂN / BỎ; mã tiếng Anh đặt ở task này (đặc tả mục 1125). Tránh `PENDING` vì trùng nghĩa "PO Pending". |
| `CreatedBy` | `INT` | NOT NULL, `FK_Need_User` → `sys_User` | người thêm |
| `CreatedAt` | `DATETIME2(0)` | NOT NULL, `DF_Need_Created DEFAULT SYSUTCDATETIME()` | thời điểm thêm |

- Đủ 6 loại ràng buộc: NOT NULL, PK, FK (`FK_Need_Pair`, `FK_Need_User`), CHECK (2), DEFAULT (2), **UNIQUE**: chỉ mục duy nhất có lọc `UX_Need_Waiting ON (FactoryID, MaterialID) WHERE NeedStatus = N'WAITING'` (đặc tả 8.2: "mỗi cặp một dòng CHỜ"). Tên đặt theo mẫu hiện có của schema (`FK_Req_*`, `CK_Req_*`, `UX_Plan_Key`), không theo mẫu dài `FK_<Source>_<Target>` của `skill.md`, để đồng nhất file schema; nếu chủ dự án muốn theo `skill.md` thì đổi tên khi viết migration.
- Người sửa cuối (thêm lại, đổi trạng thái) **không thêm cột**: ghi ở `sys_Audit_Log` như quyết định US-SUP-06.2.
- Chỉ mục phụ: **không thêm** (chưa có số đo; danh sách nhỏ). Nếu cần sẽ đo execution plan theo `skill.md` mục 4 (cần quyền `SHOWPLAN`, chủ dự án duyệt).
- Mức ảnh hưởng `baseline.json` `v3` (tính tay từ đề xuất, **cần kiểm lại khi viết migration**): bảng 24 → 25; cột 225 → 233; CHECK 65 → 67; FK 53 → 55; UNIQUE 16 → 17 (test `schema.db.test.ts` đếm cả chỉ mục duy nhất có lọc); thêm tên vào `names.*` và `added`.

### 2.2 Quyền và ma trận 54 dòng

| Mã | Mô tả | ADMIN | PLANNER | FACTORY | VIEWER |
|---|---|:-:|:-:|:-:|:-:|
| `purchase-need.view` | tab Danh sách cần mua, `GET /purchase-needs` | ✓ | ✓ | | |
| `purchase-need.edit` | nút "Đưa vào danh sách cần mua", đổi trạng thái | | ✓ | | |

- **Đề xuất ADMIN chỉ `.view`** để khớp 5a (ADMIN chỉ xem nghiệp vụ; `purchase-request.create/.status/.export` đã bỏ khỏi ADMIN) và US-SUP-07. **Mâu thuẫn với đặc tả 5.9 ("ADMIN, PLANNER thêm, bỏ")** → Q-028.
- Ma trận: 29 → **31 mã**; 54 → **57 dòng** (ADMIN 20 → 21, PLANNER 18 → 20); nếu ADMIN cũng `.edit` thì 58 dòng, ADMIN 22.
- Tác động cụ thể: migration `005_permission_purchase_need.sql` (thêm 3 dòng `sys_Role_Permission`, chạy lại được, kiểu migration 002/003) và `database/seed/02_sys_Role.sql`; `permissionCatalog.ts` (nhãn, nhóm, **bộ 20 quyền cố định của ADMIN thành 21**), `permissions.ts`, test `permissionMatrix.test.ts`, `roles.e2e.test.ts`, `seedRoles.ts`, `authInfrastructure.test.ts` (các số 29/54/20 cứng); `roles-permissions.md` (đếm và bảng); màn hình Phân quyền tự hiển thị mã mới (đọc từ catalog). FACTORY có `delivery-plan.edit` nên **thấy** khung thiếu nguồn nhưng nút bị ẩn/tắt vì thiếu `purchase-need.edit`.
- Ma trận hiện là dữ liệu: DB đã có phải chạy migration; phải có hướng dẫn trong `local-development.md`.

### 2.3 Stored procedure (`database/procedures/purchase-need/`, mỗi SP một file, TRY/CATCH, transaction, `THROW` chỉ 50400/50401/50403/50404/50409, SP chỉ trả dữ liệu thô)

| SP | Việc |
|---|---|
| `usp_PurchaseNeed_List` | lọc `status`, `factoryId`, tìm mã/tên NL; sắp xếp theo whitelist `CASE`; phân trang Tất cả/50/20/10 (`OFFSET`/`NULL`); lọc phạm vi nhà máy (G5, `@OnlyUserId`); trả `totalItems`. Mẫu: `usp_PurchaseRequest_List` |
| `usp_PurchaseNeed_Upsert` | trong transaction, `UPDLOCK, HOLDLOCK` đọc dòng WAITING của cặp: có → UPDATE `ShortageKg`, `SnapshotDate`; chưa → INSERT. Trả `NeedID` và cờ đã tạo/đã cập nhật. Kiểm cặp có trong `dim_Factory_Material` đang theo dõi (50400/50404). Nhật ký cùng transaction |
| `usp_PurchaseNeed_ChangeStatus` | WAITING → CONVERTED hoặc DROPPED; trạng thái khác WAITING → 50409; không có → 50404; trạng thái ngoài danh sách → 50400. Nhật ký cùng transaction |

Không công thức nghiệp vụ trong SQL (G3). Lượng thiếu tính ở domain (mục 3.1).

### 2.4 Endpoint (đúng M08 mục 3; thêm `/purchase-needs` vào module `purchase-request`)

| Endpoint | Quyền | Kết quả |
|---|---|---|
| `GET /purchase-needs` (page, pageSize, sort, status, factoryId, search) | `purchase-need.view` | 200 + meta; 400; 403 |
| `POST /purchase-needs` body `{factoryId, materialId}` | `purchase-need.edit` | 201 thêm mới; **200 khi cập nhật lượng của dòng WAITING** (AC-SUP-10.2); 400 cặp không còn thiếu nguồn; 403; 404 |
| `PUT /purchase-needs/:id/status` body `{status}` | `purchase-need.edit` | 200; 400; 403; 404; 409 từ trạng thái cuối |

Body `POST` **không nhận lượng từ client**: server tự tính (Q-027). Luồng: Controller → `AddPurchaseNeedService` (kiểm phạm vi G5) → lấy đầu vào cặp qua service của `position` (`LoadSuggestionBasesService`, như `SuggestPlanWeekService` đã làm; không import repository module khác) → `suggestDeliveries` ở `position/domain` → `repository.upsert`. Thêm `ListPurchaseNeedsService`, `ChangeNeedStatusService`, domain `needRules.ts` (chuyển trạng thái hợp lệ, hàm thuần).

### 2.5 Giao diện

- `/delivery-plans`: bật nút "Đưa vào danh sách cần mua" của khung thiếu nguồn khi có `purchase-need.edit`; bấm → `POST`; hiện "Đã thêm" hoặc "Đã cập nhật lượng", nút chuyển sang đã thêm. Không tự tạo đề nghị mua.
- `/purchase-requests`: **tab thứ ba "Danh sách cần mua"** (đặc tả 5.9: tab trong Đề nghị mua), `DataTable` chung: phân trang Tất cả/50/20/10, sắp xếp, lọc trạng thái và nhà máy, tìm mã/tên NL; hộp thoại đổi trạng thái (ĐÃ CHUYỂN, BỎ có xác nhận); nút theo quyền. Tab chỉ hiện khi có `purchase-need.view`. Kiểm 375px, nền tối.

### 2.6 Nhật ký (BR-53 mở rộng)

BR-53 liệt kê hành động có giá trị cũ/mới (nhu cầu, khóa, kế hoạch giao, quyền); F08 đã dùng `{"old":…,"new":…}` cho `purchase-request.status`. Đề xuất **cùng khóa**, không thêm mẫu mới, ba hành động:

| Hành động | `EntityType`/`EntityKey` | `Detail` |
|---|---|---|
| `purchase-need.add` | `fact_Purchase_Need` / `NeedID` | `{"old":null,"new":{"factoryId":…,"materialId":…,"shortageKg":…}}` |
| `purchase-need.update` (thêm lại cặp đang WAITING) | như trên | `{"old":{"shortageKg":x},"new":{"shortageKg":y}}` |
| `purchase-need.status` | như trên | `{"old":{"status":"WAITING"},"new":{"status":"CONVERTED"}}` |

`CK_Audit_Action` chỉ đòi không rỗng nên **không đổi `sys_Audit_Log`**. Sau khi duyệt, thêm 1 dòng vào BR-53 (khóa cho `purchase-need.*`) và `M08` mục 7 (hiện ghi "thêm, bỏ dòng").

### 2.7 Test dự kiến (tên theo AC)

`AC-SUP-10.1` thêm dòng WAITING với lượng thiếu đúng (đáp án tính tay trên `suggestDeliveries` với E = C+1, H = C+28); `AC-SUP-10.2` thêm lại cập nhật lượng, không thêm dòng (db: hai lần gọi, một dòng); `AC-SUP-10.3` WAITING → CONVERTED/DROPPED, từ trạng thái cuối 409; 401/403 theo vai trò (PLANNER ghi, ADMIN xem, FACTORY/VIEWER 403); phạm vi `ASSIGNED`; domain `needRules`. `test:db` trong `withRollback` (G8). Giao diện: Playwright MCP, ảnh `docs/playwright-mcp/`.

## 3. Mâu thuẫn tài liệu (nói thẳng, không chọn ngầm)

### 3.1 Q-027 — "Lượng thiếu" của khung hiện tại ≠ lượng AC-SUP-10.1 đòi lưu (chặn thiết kế)

- Đặc tả 5.9 và AC-SUP-10.1: lưu lượng thiếu "tới **hết 28 ngày dự phóng** + mức an toàn" (tồn cuối ngày không dưới L tới hết C+28).
- Khung "thiếu nguồn" đã code ở bước 13 (`ShortagePanel`, `SuggestPlanWeekService`) lấy `suggestDeliveries` với **E = max(C+1, hôm nay), H = Chủ nhật của tuần đang xem** (đặc tả 5.7 bảng "Lấy đề xuất"). Con số "thiếu từ dd/mm, x tấn" trên khung là **tới hết tuần đang xem**, nhỏ hơn hoặc khác con số tới C+28.
- Hai cách (chọn một): **(a, khuyến nghị)** server tính lại với E = C+1, H = C+28 (cùng tham số tầng 2 của BR-34, nguồn PO còn lại bản C), đúng chữ AC-SUP-10.1, không tin số từ client; khung cần ghi rõ "tới hết 28 ngày" để khỏi lệch với con số tuần; (b) lưu đúng số đang hiện trên khung (tới hết tuần) và sửa chữ của đặc tả 5.9, AC-SUP-10.1; nhanh hơn nhưng số trong danh sách đổi theo tuần người dùng đang xem.
- Phát sinh: nếu cặp không còn thiếu khi bấm (dữ liệu đổi) → đề xuất 400 "cặp không còn thiếu nguồn".

### 3.2 Q-028 — Quyền và tên bảng, mã trạng thái

- Đặc tả 5.9 dòng "Quyền": "ADMIN, PLANNER thêm, bỏ". Ma trận bước 5a: ADMIN **không** còn quyền ghi nghiệp vụ (`purchase-request.create/.status/.export` đã bỏ). Đề xuất ADMIN chỉ xem (mục 2.2). Chủ dự án chọn.
- Tên bảng `fact_Purchase_Need` (đặc tả 8.2 "ví dụ"), cột `SnapshotDate` thêm, mã trạng thái `WAITING/CONVERTED/DROPPED`: chủ dự án duyệt.

### 3.3 Không phải mâu thuẫn, nhưng cần ghi rõ: F08b khác BR-36d (Q-025)

BR-36d (`business-rules.md`, bản đồng bộ từ FE 24/10) là **tạo đề nghị mua** trực tiếp từ khung thiếu nguồn; Q-025 (a) đã chốt không làm ở bước 13. F08b là **ghi vào danh sách xem lại**, không tạo đề nghị mua (đặc tả 5.9, AC-SUP-05.2) nên **không phụ thuộc Q-025** và không làm lại BR-36d. Nếu sau này chủ dự án muốn BR-36d, đó là task riêng.

### 3.4 Lệch nhỏ cần sửa khi duyệt (không cần Q)

`USER-STORIES.md` dòng 202 ghi mã quyền "soạn khi làm"; M08 mục 3 ghi `POST` "200/201"; mục 2.4 ở trên chốt 201 mới/200 cập nhật. `AC-SUP-10.x` chưa trỏ BR: thêm BR-34, BR-35, BR-36 (lượng thiếu), BR-53 (nhật ký).

## 4. Ước lượng và rủi ro (hạn đóng băng code 09/11/2026; hôm nay 27/10)

| Việc | Công sức |
|---|---|
| Migration 004 + schema + ERD + baseline + 3 SP + migration 005 + seed | 0,25 ngày |
| Service/domain/repository/controller + e2e + `needRules` | 0,25 ngày |
| Nối nút F07, tab F08, quyền, kiểm 375px/nền tối | 0,25 ngày |
| Cập nhật docs (8 file), flow UF-14, bàn giao, PR | 0,25 ngày |
| **Tổng** | **khoảng 1 ngày làm việc** (chưa kể chờ chủ dự án chạy migration/SP và `test:db`) |

Rủi ro: (1) **chờ chủ dự án** chạy 2 migration + 3 SP rồi `test:db` là đường găng, cổng merge; (2) Q-027 (a) có độ phức tạp vừa (đọc đầu vào cặp qua `position`), tái dùng code F04c đã có nên thấp; (3) đổi ma trận làm vỡ test đếm cứng (29/54/20): đã liệt kê ở mục 2.2; (4) không có dữ liệu kiểm "thiếu nguồn" trên DB thật ngoài 34 cặp đã thấy ở bước 13: dùng được; (5) lịch xếp F08b sau 09/11 nên có thể trùng giai đoạn deploy/báo cáo: cắt đầu tiên nếu trễ, không ảnh hưởng chức năng khác (nút đã tắt có giải thích).

**Khuyến nghị:** làm, sau 09/11, chốt Q-027 và Q-028 trước. Nếu muốn làm sớm trước 09/11 (rảnh nhịp), chỉ cần chủ dự án trả lời hai câu hỏi và duyệt Gói module phần F08b.

## 5. Việc chủ dự án cần quyết (để mở khóa code)

1. Q-027: lượng thiếu tới hết C+28, server tính (a, khuyến nghị) hay lưu số của tuần đang xem (b)?
2. Q-028: ADMIN chỉ xem (khuyến nghị) hay có cả sửa; duyệt tên bảng `fact_Purchase_Need`, cột `SnapshotDate`, mã trạng thái `WAITING/CONVERTED/DROPPED`, hai mã quyền `purchase-need.view/.edit`.
3. Ghi "F08b đã duyệt ngày …" ở đầu phần F08b của M08 và bỏ `PROPOSED` ở US-SUP-10 (hoặc giao agent làm khi bắt đầu).
4. Khi code xong: sao lưu DB, chạy migration 004, 005, 3 SP, `npm run test:db`, dán kết quả.
