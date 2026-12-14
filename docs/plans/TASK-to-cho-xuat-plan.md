# TASK-to-cho-xuat — Hiện TO chờ xuất ở Vị thế và tồn còn lại khi chuyển hàng

Lập ngày 14/12/2026. **Trạng thái: phần A đã code (14/12/2026), phần B chưa code** (chủ dự án duyệt 14/12/2026: BR-81 → BR-83, phần A và phần B, Đ1 → Đ5 theo đề xuất). Nguồn chính của BR là `docs/domain/business-rules.md`, của AC là `docs/chuyen-giao/USER-STORIES.md`.
Mẫu giao diện phần A: artifact "Luồng TO chờ xuất" (chủ dự án giữ link). Phần B chưa có mẫu.

## 1. Mục tiêu và phạm vi

TO mới tạo (Created) chưa làm đổi tồn kho (BR-20, BR-66), nên màn Vị thế chưa cho thấy kho nào sắp xuất và xuất xong còn dùng được bao lâu.

- **Phần A, màn Vị thế:** hiện lượng chờ xuất, chờ về và số ngày "sau xuất"; danh sách TO chờ ở chi tiết cặp.
- **Phần B, lúc lập đề nghị chuyển:** bước xem lại hiện tồn và số ngày của hai kho trước và sau khi chuyển.

**Không làm:** không đổi SOH, DOI, mức cảnh báo, gợi ý mua (BR-25a), dự phóng (BR-69), trần và mức giữ (BR-72, BR-73); không thêm bảng, cột, stored procedure, mã quyền; không thêm cột vào file Excel của Vị thế.

## 2. Quy tắc

| Mã | Nội dung |
|---|---|
| BR-81 | **Lượng chờ xuất, chờ về của cặp** = tổng `TransferQtyKg` của TO Created có ngày xuất dự kiến đi từ cặp (chờ xuất), đến cặp (chờ về): cùng tập TO của BR-69, chỉ gồm TO tạo từ đề nghị trong V3. Không cộng vào Đi đường (BR-20), không bù trừ hai chiều, không có ở hàng tổng. Chỉ trả ở ngày chốt **mới nhất**; ngày chốt cũ không trả, vì file TO nạp sau ghi đè trạng thái (BR-70) nên không biết lúc đó TO còn chờ hay không. |
| BR-82 | **Sau xuất** của cặp có lượng chờ xuất > 0: còn lại = max(0, tồn khả dụng (BR-03) − chờ xuất); số ngày = còn lại ÷ tiêu hao/ngày (BR-08, gom số theo BR-09a); mức xếp theo BR-10 và ngưỡng hiệu lực của cặp. Không cộng chờ về, đi đường, PO. Chỉ để tham khảo: sắp xếp, lọc, đếm mức, cảnh báo và gợi ý mua vẫn theo DOI. Cặp NO_DEMAND hoặc không có số tồn thì không có số này. |
| BR-83 | **Xem trước khi chuyển K kg từ D sang R**, tính ở ngày chốt mới nhất. *Kho cho D:* còn lại = "còn lại" của BR-73 (tồn khả dụng − đề nghị SENT đi − TO Created đi − K). *Kho nhận R:* nếu nhận đủ = tồn khả dụng + K, không cộng nguồn khác. Số ngày, ngày hết hàng (BR-09) và mức của mỗi kho tính từ lượng đó như BR-82. Xem trước không ghi gì, không giữ chỗ; lúc tạo server kiểm lại theo BR-72, BR-73. |

**Vì sao "sau xuất" ở BR-82 và BR-83 có thể khác nhau:** Vị thế chỉ trừ TO đã tạo; hộp thoại trừ thêm đề nghị đang gửi (SENT) để không hứa trùng hàng. Hộp thoại phải ghi rõ lượng đã hứa trước đó.

## 3. Tiêu chí chấp nhận

**Số liệu mẫu** (như US-SUP-15): C = 20/11/2026 là ngày chốt mới nhất, hôm nay 21/11/2026, `TransferLeadDays` = 2, ngưỡng 7 / 15 / 75 ngày. D: khả dụng 5.000 kg, 100 kg/ngày, đề nghị SENT đi 300 kg, TO Created đi 200 kg sang X. R: khả dụng 500 kg, 100 kg/ngày, không có đề nghị hay TO.

### Phần A — Vị thế (US-POS-01)

- **AC-POS-01.94 (Happy, BR-81):** When xem bảng Vị thế; Then ô Đi đường của D hiện 0, dòng phụ **−200**; của X hiện dòng phụ **+200**; cặp không có TO chờ giữ ô như cũ. Dòng phụ của tiêu đề cột ghi "Chờ xuất · về".
- **AC-POS-01.95 (Edge, nhiều TO và hai chiều, BR-81):** Given D có thêm TO Created đi 800 kg và đến 150 kg; Then một dòng phụ duy nhất **−1.000 · +150**, không gộp thành −850; chú thích khi rê chuột ghi số kg và số TO từng chiều.
- **AC-POS-01.96 (Happy, BR-82, G4, đáp án tính tay):** Then ô DOI của D giữ **50,0** và ngày hết hàng 09/01/2027, kèm "sau xuất **48,0**" (4.800 ÷ 100); X không có "sau xuất". DOI, mức, số đếm mức, sắp xếp, lọc của mọi cặp bằng trước khi có tính năng.
- **AC-POS-01.97 (Edge, mức sau xuất, BR-82, BR-09a, G4):** Given chỉ đổi tổng chờ xuất của D: 3.500 kg → **15,0**, Cân đối, không tô màu; 3.501 kg → hiện **15,0** nhưng mức Cảnh báo, tô theo mức Cảnh báo; 4.301 kg → hiện **7,0**, mức Nguy cấp; 5.200 kg → còn lại 0, **0,0**, Nguy cấp. Mức do server trả; tên mức có trong chú thích, không chỉ dựa vào màu.
- **AC-POS-01.98 (Happy, ba giai đoạn, BR-20, BR-70, BR-81):** Given TO 200 kg D → X. Khi Created: như AC-POS-01.94. Khi file báo Shipped: dòng phụ của D, X và "sau xuất" mất, Đi đường của X = **200**. Khi file báo Received: Đi đường của X = **0**. Không lúc nào 200 kg hiện ở cả dòng phụ và Đi đường.
- **AC-POS-01.99 (Edge, ngày chốt cũ, BR-81):** Given ngày chốt 18/11/2026; Then API trả trống cho chờ xuất, chờ về, "sau xuất"; giao diện không hiện.
- **AC-POS-01.100 (Happy, chi tiết cặp, BR-81):** When mở chi tiết D; Then có mục "TO chờ xuất, chờ về (1)": số TO, "Xuất sang X", −200 kg, ngày dự kiến xuất; câu "Sau khi xuất: còn 4.800 kg · 48,0 ngày". Ở chi tiết X: "Về từ D", +200 kg, ngày dự kiến về = ngày xuất + 2. Không có TO chờ thì không có mục này.
- **AC-POS-01.101 (Edge, quá ngày):** Given ngày dự kiến xuất 19/11/2026, trước hôm nay; Then TO vẫn được tính và hiện, kèm chữ "quá ngày"; ngày dự kiến đúng 21/11/2026 thì không.
- **AC-POS-01.102 (Edge, không nhu cầu, thiếu tồn, BR-11, BR-82):** Given cặp NO_DEMAND hoặc không có số tồn mà có TO chờ xuất; Then vẫn có số chờ xuất, không có "sau xuất".
- **AC-POS-01.103 (Security, G5):** Given người phạm vi ASSIGNED chỉ có X; Then thấy TO chờ về của X và mã nhà máy D, không thấy tồn, DOI hay "sau xuất" của D; gọi chi tiết D → 403.
- **AC-POS-01.104 (Happy, bố cục):** Given cùng dữ liệu với bản `dev`, VI và EN, sáng và tối, 375 / 768 / 1280 / 1536 px; Then chiều cao mỗi dòng và hàng tiêu đề chênh **0 px**; bề rộng cột DOI ở VI không tăng; hàng tổng không có dòng phụ.
- **AC-POS-01.105 (Happy, G3, G2):** Then mọi số do server trả, công thức nằm ở `domain/`; không có migration, SP mới hay SP sửa; file Excel Vị thế không đổi cột.
- **AC-POS-01.106 (Happy, dự phóng, BR-69, G3, G4):** Given TO 200 kg D → X xuất 23/11/2026; When mở bảng dự phóng ở dạng rút gọn; Then ngày 23/11 của D là một dòng sự kiện, ô "Hàng về" ghi "Chờ xuất **−200**"; ngày 25/11 của X ghi "Chờ về **+200**". Tồn từng ngày, các mốc và biểu đồ bằng trước khi sửa.

### Phần B — Bước xem lại khi chuyển hàng (US-SUP-15)

- **AC-SUP-15.30 (Happy, BR-83, G4, đáp án tính tay):** When chuyển 600 kg từ D sang R, tới bước xem lại; Then hiện:

  | Kho | Hiện tại | Sau khi chuyển |
  |---|---|---|
  | D (cho) | 5.000 kg · 50,0 ngày · 09/01/2027 · Cân đối | 3.900 kg · **39,0** ngày · 29/12/2026 · Cân đối |
  | R (nhận) | 500 kg · 5,0 ngày · 25/11/2026 · Nguy cấp | 1.100 kg · **11,0** ngày · 01/12/2026 · Cảnh báo |

  và câu "Đã trừ 500 kg hứa chuyển trước đó (đề nghị 300, TO chờ xuất 200)". Lượng hứa trước bằng 0 thì không có câu này.
- **AC-SUP-15.31 (Edge, biên mức giữ, BR-73, BR-83, G4):** Given D; When 3.000 kg; Then D sau chuyển 1.500 kg · 15,0 ngày · Cân đối, không phải xác nhận. When 3.001 kg; Then 1.499 kg, hiện 15,0 ngày, mức Cảnh báo, và bước xác nhận của BR-73 vẫn mở như cũ. When 4.500 kg; Then 0 kg · 0,0 ngày · 20/11/2026 · Nguy cấp.
- **AC-SUP-15.32 (Happy, hai chiều):** When chọn "Chuyển đi" hoặc "Nhận về"; Then D luôn là kho cho thật, R là kho nhận thật, không theo nhà máy đang xem.
- **AC-SUP-15.33 (Edge, vượt trần, số liệu vừa đổi, BR-72):** When xem trước 4.501 kg; Then 400 nêu tối đa 4.500 kg. Given số liệu đổi giữa lúc xem trước và lúc tạo; Then lúc tạo kiểm lại theo số mới (400 hoặc 409 như AC-SUP-15.12), không dùng số đã xem trước.
- **AC-SUP-15.34 (Edge, không nhu cầu, chưa có tồn, BR-11):** Given một kho NO_DEMAND; Then vẫn hiện kg, số ngày ghi "Không nhu cầu". Given R chưa có số tồn; Then hiện tại ghi "chưa có tồn", sau khi chuyển tính từ 600 kg = 6,0 ngày.
- **AC-SUP-15.35 (Error, không tải được xem trước):** When xem trước lỗi mạng hoặc 500; Then hiện câu báo và nút thử lại; vẫn cho tạo, vì server kiểm lại lúc tạo.
- **AC-SUP-15.36 (Security, BR-66, G5):** Given chưa đăng nhập → 401; thiếu `transfer-request.create` hoặc phạm vi ASSIGNED → 403, không trả số tồn.
- **AC-SUP-15.37 (Happy, G3):** Then xem trước không ghi CSDL, không ghi nhật ký, không giữ chỗ; giao diện không có công thức tính lượng còn lại hay số ngày; "còn lại" của D bằng đúng số ở bước xác nhận BR-73.

## 4. Cách làm dự kiến

1. **Domain (kèm test tính tay):** một hàm "số ngày, ngày hết hàng, mức từ một lượng kg" dùng lại cách tính của `calculatePosition.ts`; BR-83 dùng lại `remainingAfterKg` ở `manualTransfer.ts`.
2. **API:** Vị thế (danh sách, chi tiết) thêm trường; thêm một đường đọc `GET /transfer-requests/manual-preview`. Không đổi trường cũ. `usp_Position_LoadSnapshot` đã trả đủ TO chờ (tập 17).
3. **Giao diện:** ô Đi đường, ô DOI, tiêu đề cột, mục TO ở chi tiết cặp; bước xem lại của `ManualTransferDialog`; chữ VI/EN.
4. Hai PR: phần A trước, phần B sau; phần B dùng lại hàm domain của phần A.

**Rủi ro chính:** hàm tính mức lệch với `calculatePosition` (chặn bằng test so hai đường tính trên cùng dữ liệu); cột chật ở EN (AC-POS-01.104). **Quay lại:** deploy lại bản trước, không có thay đổi CSDL.

## 5. Quyết định (chủ dự án duyệt 14/12/2026)

| # | Câu hỏi | Chốt |
|---|---|---|
| Đ1 | BR-81, BR-82 và phần A | Làm trước |
| Đ2 | BR-83 và phần B | Làm sau phần A |
| Đ3 | TO quá ngày dự kiến mà ERP chưa báo xuất | Vẫn tính, ghi "quá ngày" (AC-POS-01.101) |
| Đ4 | Hộp thoại "Tạo TO" (Nguồn điều chuyển) và "Đồng ý" có hiện số xem trước không | Chưa làm |
| Đ5 | Bảng dự phóng ghi rõ ngày trừ, cộng TO chờ | Làm trong phần A, chỉ hiển thị (AC-POS-01.106) |
