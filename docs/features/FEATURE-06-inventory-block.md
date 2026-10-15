# FEATURE-06 — Chặn tồn thủ công (giao diện: "Tồn bị khóa")
Status: IMPLEMENTED (TASK-027, 10/10/2026)
Owner: chủ dự án
Source: handoff mục 4, 5 (tồn khả dụng trừ chặn); SQL `fact_Inventory_Block`
Ưu tiên: S · Sprint 4 (công thức đã tính chặn từ TASK-019)

Tên trên giao diện (chủ dự án chốt 10/10/2026): **Tồn bị khóa** — thao tác Khóa hàng / Mở khóa (EN: Locked stock / Lock stock / Unlock). Code, API, bảng giữ tên `block`. Lý do: chữ tự do; không có ngày dự kiến mở.

## Mục tiêu và phạm vi
Trừ khỏi tồn khả dụng các lô đang bị giữ mà D365 vẫn tính trong SOH. Dữ liệu chặn tách khỏi SOH nên không mất khi nạp snapshot mới.
- Trong: tạo, bỏ chặn, xem danh sách.
- Chưa làm: sửa số kg sau khi tạo (thay bằng bỏ chặn và tạo lệnh mới) `PROPOSED`; đính kèm phiếu kiểm nghiệm.

## Người dùng
Khóa, mở khóa: ADMIN, PLANNER; FACTORY với nhà máy được gán. Xem danh sách: mọi vai trò (FACTORY chỉ nhà máy được gán).

## Đầu vào
| Trường | Bắt buộc | Kiểm tra |
|---|---|---|
| factoryId, materialId | Có | Trong phạm vi người dùng |
| blockedKg | Có | Số nguyên > 0 (kg, BR-01a) |
| reason | Không | Tối đa 250 ký tự |
| startDate | Có | |
| (bỏ chặn) endDate | Có | ≥ startDate |

## Luồng thành công
1. Tạo: nhập thông tin → lưu với người tạo, thời điểm.
2. Bỏ chặn: chọn lệnh đang hiệu lực, nhập ngày kết thúc → lưu `EndDate`, `ReleasedBy`, `ReleasedAt`.
3. Bảng vị thế phản ánh theo BR-04.

## Quy tắc và quyền
BR-04, BR-04a, BR-28, BR-28a.

## Lỗi và trường hợp biên
Số kg ≤ 0 hoặc lẻ (400); cặp không có trong danh mục (400); tổng lệnh đang khóa + lệnh mới vượt SOH ở ngày chốt mới nhất (400, báo số kg tối đa còn khóa được — BR-28a); ngày kết thúc trước ngày bắt đầu (400); bỏ chặn lệnh đã bỏ (409, báo trước lỗi ngày — chủ dự án chọn 10/10/2026); lệnh không tồn tại (404); FACTORY tạo hoặc bỏ cho nhà máy khác (403). Ngày kết thúc bằng ngày bắt đầu được phép (lệnh không hiệu lực ngày chốt nào).

## Acceptance Criteria
- AC-06.01: Tạo chặn 100 kg bắt đầu ngày C → tồn khả dụng tại C giảm 100 kg.
- AC-06.02: Bỏ chặn với ngày kết thúc C → tại C lệnh không còn hiệu lực; tại C − 1 vẫn còn.
- AC-06.03: Nạp lại SOH cùng ngày chốt → lệnh chặn vẫn còn.
- AC-06.04: Bỏ chặn thiếu ngày kết thúc → 400, dữ liệu không đổi.
- AC-06.05 (BR-28a, 10/10/2026): Khóa nhiều lần cùng một cặp, tổng các lệnh đang khóa vượt SOH ở ngày chốt mới nhất → lệnh làm vượt bị từ chối (400), báo số kg tối đa; lệnh đã mở khóa không tính.

## Vị trí trong kiến trúc
Đã làm (TASK-027): Domain `modules/blocks/domain/blockRules.ts` (`parseNewBlock`, `parseReleaseBody`, `checkRelease`, `blockStatus`); hiệu lực tại C (BR-04) tính ở truy vấn vị thế (`MssqlPositionDataRepository`), không lặp. Application: `ListBlocksService`, `CreateBlockService`, `ReleaseBlockService` (khóa dòng `UPDLOCK` khi mở khóa). UI: `src/features/blocks/` (màn hình Tồn bị khóa, hộp Khóa hàng / Mở khóa dùng chung với khung chi tiết bảng vị thế); bảng vị thế có 🔒 ở cột Khả dụng và lọc nhanh; bảng điều khiển có ô Tồn bị khóa. Ngày mặc định của form = ngày chốt đang xem (DEC-19: giao diện không tính "hôm nay").

## Liên kết
API: `architecture/api-contract.md` (FEATURE 06).
