# Vai trò và quyền

Từ TASK-039 (RBAC động, DM-27): **danh mục mã quyền nằm ở code**, **vai trò và quyền của vai trò nằm ở CSDL** (`sys_Role`, `sys_Role_Permission`). ADMIN tạo, sửa, xóa vai trò và tick quyền (màn hình Phân quyền, TASK-040). Bảng dưới là **dữ liệu khởi tạo**: quyền thật đang chạy xem bằng `GET /roles` hoặc màn hình Phân quyền.

## 1. Vai trò

| Vai trò khởi tạo | Ai | Phạm vi nhà máy | Trạng thái |
|---|---|---|---|
| ADMIN | Quản trị hệ thống. **Vai trò hệ thống**: luôn có **mọi** mã quyền trong danh mục (tính trong code, kể cả mã thêm sau này), không sửa quyền, không xóa. **Chủ dự án quyết 08/11/2026 (BR-58)**, thay Q2 (bộ 21 mã, ADMIN không làm nghiệp vụ điều phối) để thuận tiện cho vai trò thử nghiệm | `ALL` | CONFIRMED (08/11/2026) |
| PLANNER | Người lập kế hoạch, mua hàng nội bộ | `ALL` | CONFIRMED |
| FACTORY | Người dùng tại nhà máy | `ASSIGNED` (chỉ nhà máy trong `sys_User_Factory`) | CONFIRMED |
| VIEWER | Người chỉ xem (ban quản lý) | `ALL` | CONFIRMED |

- Một người một vai trò (`sys_User.RoleCode`, khóa ngoại tới `sys_Role`).
- Mã vai trò là khóa, **không đổi được** (A2): chữ hoa không dấu, số, `_`, bắt đầu bằng chữ, 2–30 ký tự. Tên, mô tả, phạm vi, quyền sửa được.
- **Phạm vi nhà máy là thuộc tính của vai trò** (A3): `ALL` thấy mọi nhà máy; `ASSIGNED` chỉ thấy nhà máy được gán, tài khoản phải có ít nhất một nhà máy.
- Vai trò còn người dùng thì không xóa được (409 kèm số người).

## 2. Danh mục quyền và dữ liệu khởi tạo `CONFIRMED` (chủ dự án duyệt 12/10/2026, TASK-039; giữ đúng hành vi TASK-038)

36 mã (28 mã hiện có, gồm `transfer.view` thêm ở PR #8, `audit.view` mới và `purchase-need.view`, `purchase-need.edit` thêm ở F08b, migration 005; thêm 4 mã `transfer-request.*` ở F09, migration 009, 16/11/2026; thêm `report.view` ở F10, migration 011, 20/11/2026), 13 nhóm. Số mã mỗi vai trò đã đối chiếu với seed `02_sys_Role.sql` (WP2, Q-020): ADMIN 36 (đủ mọi mã, từ 08/11/2026; trước đó 21), PLANNER 25, FACTORY 12, VIEWER 8 (81 dòng; 77 dòng trước migration 011, 67 dòng trước migration 009, 57 dòng trước 08/11/2026). Cột vai trò là dữ liệu khởi tạo (script DM-27). **Ma trận dưới đây là bản sau thay đổi 25/10/2026** (Q2 → Q4, Q7): ADMIN 20, PLANNER 18, FACTORY 10, VIEWER 6 (cột ADMIN sau đó đổi thành đủ mọi mã ngày 08/11/2026, xem dưới). Seed (54 dòng), code và test đã sửa ở bước 5a (26/10/2026); DB đã dựng cần migration `003_permission_matrix_5a.sql` (59 → 54 dòng). ADMIN giữ quyền xem: `CONFIRMED` (Q-018, 26/10/2026). **08/11/2026 (BR-58):** cột ADMIN có ✓ ở mọi dòng; DB đã dựng cần migration `008_admin_full_permissions.sql` (ADMIN 21 → 31 dòng, 57 → 67). **16/11/2026 (F09, BR-66):** thêm 4 mã `transfer-request.*` (ADMIN, PLANNER đủ 4; FACTORY, VIEWER chỉ `view`); DB đã dựng cần migration `009_transfer_request.sql` (67 → 77 dòng). **20/11/2026 (F10, BR-75, Gói M15 bước B1):** thêm mã `report.view` (ADMIN, PLANNER, FACTORY, VIEWER), nhóm mới "Báo cáo"; DB đã dựng cần migration `011_report_permission.sql` (77 → 81 dòng).

> **Rủi ro phân tách nhiệm vụ (để chủ dự án nắm):** ADMIN nay vừa quản tài khoản, phân quyền, xem nhật ký, vừa nạp file, khóa tồn, sửa kế hoạch giao, tạo đề nghị mua. Một tài khoản ADMIN làm được cả việc nghiệp vụ lẫn việc tự cấp quyền cho mình hoặc người khác, nên nhật ký thao tác (`audit.view`) là nguồn đối soát duy nhất. Chấp nhận cho giai đoạn thử nghiệm; nếu lên sản xuất thật nên có ít nhất một vai trò tự tạo không phải ADMIN cho người làm nghiệp vụ, và giữ số tài khoản ADMIN ít.

| Nhóm | Mã | Việc / API | ADMIN | PLANNER | FACTORY | VIEWER |
|---|---|---|:-:|:-:|:-:|:-:|
| Tổng quan | `dashboard.view` | màn hình, `GET /dashboard/summary` | ✓ | ✓ | ✓ | ✓ |
| Vị thế | `position.view` | `GET /position`, `/position/detail`, `GET /demand-overrides*` | ✓ | ✓ | ✓ (NM gán) | ✓ |
| Vị thế | `demand-override.edit` | sửa, bỏ nhu cầu tháng sửa tay (BR-05a) | ✓ | ✓ | ✓ (NM gán) |  |
| Nạp dữ liệu | `import.view` | lịch sử nạp, cảnh báo của lần nạp; (đã duyệt 08/11/2026, Q-071): bảng file dự báo và lịch sử chọn file chốt, `GET /imports/forecast/versions`, `/selections` | ✓ | ✓ | | |
| Nạp dữ liệu | `import.run` | nạp file (web, CLI); (đã duyệt 08/11/2026, Q-071): chọn file chốt dự báo, về mặc định, `PUT /imports/forecast/selection` (không thêm mã quyền) | ✓ | ✓ |  |  |
| Danh mục | `catalog.view` | màn hình Danh mục (API tra cứu vẫn mở, A5) | ✓ | ✓ | ✓ | ✓ |
| Danh mục | `material.edit` | sửa thuộc tính NL | ✓ | | | |
| Danh mục | `supplier.edit` | sửa lead time NCC | ✓ | | | |
| Danh mục | `factory-material.edit` | bật, tắt theo dõi cặp NM–NL | ✓ | ✓ |  |  |
| Danh mục | `threshold.edit` | ghi đè ngưỡng theo cặp | ✓ | ✓ | | |
| Danh mục | `system-config.edit` | sửa `cfg_System` | ✓ | | | |
| Tồn bị khóa | `block.view` | màn hình, `GET /blocks` | ✓ | ✓ | ✓ (NM gán) | ✓ |
| Tồn bị khóa | `block.create` | Khóa hàng | ✓ | ✓ | ✓ (NM gán) |  |
| Tồn bị khóa | `block.release` | Mở khóa | ✓ | ✓ | ✓ (NM gán) |  |
| Kế hoạch giao | `delivery-plan.view` | màn hình, `GET /delivery-plans`, `/po-options` | ✓ | ✓ | ✓ (NM gán) | ✓ |
| Kế hoạch giao | `delivery-plan.edit` | sửa kế hoạch giao, nút "Đề xuất" (TASK-036) | ✓ | ✓ | ✓ (NM gán) |  |
| Điều chuyển | `transfer.view` | màn hình Điều chuyển, `GET /transfers`, chi tiết theo số TO (BR-42 → BR-47; migration 002, PR #8) | ✓ | ✓ | ✓ (NM gán: kho đi hoặc kho đến) | ✓ |
| Đề nghị điều chuyển | `transfer-request.view` | tab "Đề nghị điều chuyển", danh sách, mục đề nghị đang gửi ở chi tiết cặp (BR-66); dòng thời gian của đề nghị (Q-114) | ✓ | ✓ | ✓ (NM gán: bên cho hoặc bên nhận) | ✓ |
| Đề nghị điều chuyển | `transfer-request.create` | xem đề xuất nguồn, tạo đề nghị (BR-60, BR-61, BR-63) | ✓ | ✓ |  |  |
| Đề nghị điều chuyển | `transfer-request.status` | đổi trạng thái, xác nhận khớp TO (BR-63, BR-65); Hủy và Đồng ý tạo TO, cần phạm vi ALL (BR-67, chưa code) | ✓ | ✓ |  |  |
| Đề nghị điều chuyển | `transfer-request.export` | xuất Excel | ✓ | ✓ |  |  |
| Đề nghị mua | `purchase-request.view` | màn hình, danh sách, gợi ý | ✓ | ✓ | | |
| Đề nghị mua | `purchase-request.create` | tạo đề nghị | ✓ | ✓ |  |  |
| Đề nghị mua | `purchase-request.status` | đổi trạng thái | ✓ | ✓ |  |  |
| Đề nghị mua | `purchase-request.export` | xuất Excel | ✓ | ✓ |  |  |

Ghi chú (Q-078, chủ dự án duyệt 14/11/2026): xuất Excel vị thế, Excel kế hoạch giao và ảnh lịch giao gửi NCC dùng quyền xem của màn đó (`position.view`, `delivery-plan.view`), phạm vi nhà máy như màn xem; mã `.export` riêng chỉ cho chứng từ (Đề nghị mua). Không thêm mã quyền.
| Danh sách cần mua | `purchase-need.view` | tab Danh sách cần mua, `GET /purchase-needs` (F08b, Q-028, 27/10/2026) | ✓ | ✓ | | |
| Danh sách cần mua | `purchase-need.edit` | nút "Đưa vào danh sách cần mua", `POST /purchase-needs`, `PUT /purchase-needs/:id/status` (F08b, Q-028) | ✓ | ✓ |  |  |
| Báo cáo | `report.view` | Nhóm "Báo cáo" trên thanh bên, trang `/reports` (năm tab R1 → R5), mọi `GET /reports/*` (BR-74 → BR-80). Chỉ đọc, không có mã ghi hay xuất riêng (F10, migration 011, 20/11/2026) | ✓ (BR-58) | ✓ | ✓ (NM gán, BR-75) | ✓ |
| Người dùng, phân quyền | `user.view` | màn hình Tài khoản, `GET /users` | ✓ | | | |
| Người dùng, phân quyền | `user.create` | tạo tài khoản | ✓ | | | |
| Người dùng, phân quyền | `user.update` | sửa, gán vai trò, nhà máy, khóa, đặt lại mật khẩu (Q-052) | ✓ | | | |
| Người dùng, phân quyền | `user.delete` | xóa tài khoản chưa có dữ liệu | ✓ | | | |
| Người dùng, phân quyền | `role.view` | màn hình Phân quyền, `GET /roles`, `GET /permissions` (bản 3: `GET /roles` mở cho `role.view` **hoặc** `user.view` để màn hình Tài khoản có ô chọn vai trò — chủ dự án chốt 17/10/2026, TASK-B02 D2) | ✓ | | | |
| Người dùng, phân quyền | `role.manage` | tạo, sửa, xóa vai trò | ✓ | | | |
| Hệ thống | `api-docs.view` | `/api/docs/` (gọi thử vẫn theo quyền của từng API). Trang bắt buộc mật khẩu: HTTP Basic Auth bằng tài khoản của ứng dụng, rồi kiểm `api-docs.view` từ CSDL mỗi request (thiếu quyền → 403; sai mật khẩu hoặc tài khoản khóa → 401 chung). Phủ cả `/api/docs-json`, mọi môi trường. Mặc định chỉ ADMIN; vai trò khác gán qua màn Phân quyền. Mục menu "Tài liệu API" chỉ hiện khi có mã này (Q-005, chủ dự án đổi quyết định 05/11/2026) | ✓ | | | |
| Hệ thống | `audit.view` | màn hình Nhật ký thao tác, API xem nhật ký (mới 25/10/2026, Q7) | ✓ | | | |

Không có mã (mọi người đã đăng nhập): đổi mật khẩu của mình; tra cứu dùng chung `GET /factories`, `/materials`, `/suppliers`, `/factory-materials`, `/config/system`, `/config/thresholds` (A5) và `GET /position/snapshot-dates` (ô chọn ngày của Tổng quan, Tồn bị khóa, Đề nghị mua, Vị thế); mọi dữ liệu vẫn lọc theo phạm vi nhà máy.
Chưa có API: tải lại file gốc của lần nạp (khi làm sẽ thêm mã quyền).

## 3. Quy tắc áp dụng
- Quyền kiểm ở **server** cho mọi API; giao diện chỉ ẩn hoặc vô hiệu nút, menu. `CONFIRMED` (HO 9, M03 "phân quyền theo vai trò và theo nhà máy")
- Đổi quyền, vai trò, nhà máy, khóa tài khoản có hiệu lực ở **request kế tiếp**, không cần đăng nhập lại (A6). `CONFIRMED`
- Mọi API yêu cầu đăng nhập, trừ đăng nhập, đăng xuất, kiểm tra sức khỏe. `PROPOSED`
- Gọi API với nhà máy ngoài phạm vi → bị từ chối; API danh sách tự lọc theo phạm vi. `PROPOSED`
- Không có tự đăng ký; Admin tạo tài khoản. `CONFIRMED` (D4, 12/10/2026)
- Xóa tài khoản chỉ khi **chưa có dữ liệu**; đã có (nạp file, khóa tồn, kế hoạch, đề nghị, sửa tay, cấu hình, vai trò) → từ chối, dùng khóa (`IsActive = 0`). `CONFIRMED` (D3, 12/10/2026)
- Không tự khóa, tự hạ quyền ADMIN, tự đổi vai trò, tự xóa chính mình; đặt lại mật khẩu của mình dùng "Đổi mật khẩu". `CONFIRMED`
- **A7** (chủ dự án chốt 13/10/2026): chỉ tài khoản vai trò ADMIN được gán vai trò ADMIN, hoặc sửa, khóa, gán nhà máy, đặt lại mật khẩu, xóa tài khoản ADMIN. Vai trò khác có quyền `user.*` không tự nâng quyền được. `CONFIRMED`
- Không có khách (không đăng nhập). `PROPOSED`

## 4. Cách code dùng quyền (TASK-038, TASK-039)
- Danh mục mã: `server/src/modules/auth/domain/permissions.ts` (`PERMISSIONS`, nhóm `PERMISSION_GROUPS`, `ADMIN_PERMISSIONS` = toàn bộ `PERMISSIONS` (BR-58, 08/11/2026); `resolvePermissions` trả đủ danh mục cho ADMIN, bỏ qua dòng CSDL — A4; API sửa quyền, phạm vi hoặc xóa vai trò ADMIN trả 403). Không so tên vai trò để quyết quyền ở chỗ khác (trừ quy tắc ADMIN ở `roleRules.ts`, `userRules.ts`).
- Quyền của người dùng: `requireAuth` đọc người dùng + vai trò + quyền trong một truy vấn mỗi request (`MssqlUserRepository.findProfile`), gắn `AuthUser { role, factoryScope, factoryIds, permissions }`.
- Route: `requirePermission('<mã>')` sau `requireAuth`; service, CLI kiểm lại bằng `hasPermission(user, '<mã>')`. Phạm vi nhà máy: `canAccessFactory`, `factoryScope`, `requireFactoryScope` theo `user.factoryScope`.
- Spec OpenAPI: `access: '<mã>'` (`x-permission`, `x-access`); test so mã quyền của route với spec.
- `/auth/login`, `/auth/me` trả `role`, `roleName`, `factoryScope`, `permissions`; giao diện kiểm `can(user, '<mã>')`, menu và trang theo `TAB_PERMISSION` (`src/features/auth/permissions.ts`).
- Thêm mã quyền mới: thêm vào danh mục server và giao diện (test so hai danh mục), dòng ở bảng mục 2, đáp án `server/tests/fixtures/seedRoles.ts`; vai trò nào có mã mới thì tick ở màn hình Phân quyền (ADMIN có mã mới ngay, không cần tick; thêm dòng ADMIN vào seed `02_sys_Role.sql` và một migration để dữ liệu khớp) (hoặc script dữ liệu nếu cần cho dữ liệu khởi tạo).

## 5. Mã quyền đã chốt, chờ code (chưa có trong danh mục `PERMISSIONS`)

Bảng mục 2 phải khớp từng mã với code, seed và đáp án (`server/tests/unit/permissionMatrix.test.ts`), nên mã đã chốt mà chưa code ghi ở đây. Bước code đầu tiên của module chuyển dòng lên bảng mục 2 cùng lúc với: thêm mã vào `PERMISSIONS` (server) và danh mục giao diện, nhóm mới trong `PERMISSION_GROUPS` (nếu có), đáp án `server/tests/fixtures/seedRoles.ts`, dòng ở seed `02_sys_Role.sql` và một migration cho DB đã dựng (chủ dự án duyệt và chạy).

Hiện không có mã nào chờ code (`report.view` đã chuyển lên mục 2 ở bước B1 của M15, 20/11/2026).
