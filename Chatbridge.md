# Research ChatBridge: chia task cho dev

**Mục tiêu chung:** trước khi code, team cần biết chắc cách lấy tin nhắn từ Zalo và WhatsApp (lịch sử và tin mới), cách lưu local an toàn, và cách đẩy dữ liệu sang Margince CRM và Google Sheet một cách tin cậy (dùng Outbox).

**Mỗi task research phải nộp lại:**
- Một file `research/<task>.md` có các phần: Tóm tắt, Khả năng và giới hạn, Rủi ro, Đề xuất.
- Một PoC chạy được (nếu task có yêu cầu).
- Demo 10 phút cho team.

**Thứ tự đề xuất:** R1, R2 và R3 làm song song trước. R4 và R5 làm sau, vì cần kết quả của R1/R2 để biết data model tin nhắn. R6 và R7 làm cuối, khi đã có data model và outbox.

---

## R1. Zalo: thư viện `zca-js`

**Mục tiêu:** đánh giá xem `zca-js` (thư viện không chính thức cho tài khoản Zalo cá nhân) có dùng được để lấy lịch sử tin nhắn và bắt tin mới không.

**Câu hỏi cần trả lời:**
1. Đăng nhập thế nào: QR code hay cookie + IMEI + user agent? Session sống bao lâu? Làm sao lưu session và đăng nhập lại mà không phải quét QR lại?
2. **Tin mới:** dùng `listener` với event `message`. Thư viện có phân biệt được chat 1-1 và chat nhóm, tin của mình gửi đi và tin nhận về không? Nó hỗ trợ những loại nội dung nào (text, ảnh, file, sticker, reaction, thu hồi tin)?
3. **Lịch sử:** thư viện có API lấy tin cũ không (ví dụ event `old_messages` hoặc hàm request tin cũ)? Lấy được bao xa? Có phân trang không? Lấy được cho cả nhóm và 1-1 không?
4. Khi mất kết nối thì sao: có tự reconnect không? Những tin đến trong lúc offline có bị mất không?
5. Rate limit và nguy cơ bị khóa tài khoản. Có vi phạm điều khoản của Zalo không?
6. Phương án thay thế: Zalo OA API chính thức. Nó chỉ dùng cho Official Account, không dùng cho tài khoản cá nhân. So sánh hai hướng.

**Việc cần làm:**
- Đọc docs và source của `zca-js`, xem issue trên GitHub (các lỗi hay gặp, tình trạng bảo trì, ngày release gần nhất).
- Viết PoC bằng Node.js gồm 3 phần: (a) đăng nhập và lưu session, (b) in ra mọi tin nhắn mới đến, (c) lấy N tin gần nhất của một cuộc chat.
- Ghi lại cấu trúc JSON thật của tin nhắn với mỗi loại nội dung.

**Kết quả cần nộp:** file research, PoC, bảng ánh xạ các trường từ tin nhắn Zalo sang data model chung.

**Hoàn thành khi:** PoC bắt được tin mới trong khoảng 5 giây và lấy được lịch sử của ít nhất một cuộc chat 1-1 và một nhóm (hoặc ghi rõ là không làm được và vì sao). Rủi ro bị khóa tài khoản phải được nêu rõ.

**Ước lượng:** 2–3 ngày

---

## R2. WhatsApp: lấy lịch sử, tin mới và đồng bộ

**Mục tiêu:** chọn được hướng tích hợp WhatsApp đáp ứng cả lịch sử lẫn tin mới.

**Câu hỏi cần trả lời:**
1. **WhatsApp Cloud API (Meta, chính thức):**
   - Tin mới đến qua webhook. Cần làm gì để setup: Meta App, số điện thoại, verify token, endpoint HTTPS?
   - **Lịch sử:** Cloud API không có endpoint để kéo lịch sử. Cần kiểm tra cơ chế **Coexistence**: khi onboard số đang dùng WhatsApp Business App, Meta đồng bộ lịch sử khoảng 6 tháng qua webhook. Cần xác nhận điều kiện áp dụng và cách hoạt động thực tế.
   - Quy tắc cửa sổ 24 giờ, message template, chi phí.
2. **Hướng không chính thức (Baileys hoặc whatsapp-web.js):** dùng kiểu multi-device, liên kết bằng QR. Lịch sử được đồng bộ khi liên kết thiết bị (event kiểu `messaging-history.set`). Cần đánh giá rủi ro bị khóa số.
3. **Đồng bộ:** làm sao để không mất tin và không bị trùng?
   - Dùng message ID để loại trùng (idempotency).
   - Webhook có retry không? Có cần trả 200 thật nhanh rồi mới xử lý không?
   - Khi webhook không gửi tới được thì bù lại thế nào?
4. Trạng thái tin (sent, delivered, read), media (tải về qua media ID, link có hạn sử dụng).

**Việc cần làm:**
- Đọc docs của Meta về Cloud API, webhook và Coexistence.
- PoC: dựng một webhook nhận tin (dùng ngrok hoặc cloudflared để test), lưu tin vào DB, loại trùng theo `message.id`.
- (Tùy chọn) PoC Baileys để thử lấy lịch sử khi liên kết thiết bị.

**Kết quả cần nộp:** file research có bảng so sánh Cloud API, Coexistence và Baileys (lịch sử, độ ổn định, chi phí, rủi ro, mức độ hợp lệ), PoC webhook, và đề xuất hướng nên chọn.

**Hoàn thành khi:** PoC nhận được tin mới qua webhook và không lưu trùng khi webhook gửi lại. Câu hỏi "lấy lịch sử được không, lấy được bao xa" có câu trả lời rõ ràng.

**Ước lượng:** 2–3 ngày

---

## R3. Outbox pattern

**Mục tiêu:** hiểu Outbox pattern và thiết kế bảng outbox cho ChatBridge, để việc đẩy dữ liệu sang Margince và Google Sheet không bị mất và không bị trùng.

**Câu hỏi cần trả lời:**
1. Transactional Outbox là gì? Nó giải quyết vấn đề "dual write" thế nào (lưu DB thành công nhưng gọi API thất bại, hoặc ngược lại)?
2. Chọn cách gửi event: polling (worker định kỳ quét bảng) hay CDC (đọc log thay đổi của DB). Với quy mô của mình nên chọn cách nào?
3. Đảm bảo at-least-once, nghĩa là đích nhận có thể bị trùng, nên phía nhận cần idempotency key.
4. Retry với exponential backoff, số lần thử tối đa, dead letter (trạng thái `failed`), có cần giữ đúng thứ tự event không.
5. Khi nào xóa hoặc archive các bản ghi đã gửi xong.

**Việc cần làm:**
- Đọc tài liệu (ví dụ microservices.io, mục Transactional Outbox).
- Thiết kế schema bảng `outbox`: `id`, `aggregate_type`, `aggregate_id`, `event_type`, `payload`, `destination` (margince/sheet), `status`, `attempts`, `next_retry_at`, `last_error`, `created_at`.
- PoC: lưu tin nhắn và bản ghi outbox trong cùng một transaction, rồi cho một worker gửi đi (gọi API giả lập). Thử trường hợp API lỗi để thấy cơ chế retry.

**Kết quả cần nộp:** file research, sơ đồ luồng, schema, PoC.

**Hoàn thành khi:** khi tắt worker hoặc API giả lập lỗi, không có event nào bị mất, và event được gửi lại khi hệ thống chạy lại.

**Ước lượng:** 1–2 ngày

---

## R4. Mã hóa, giải mã tin nhắn và lưu local

**Mục tiêu:** chọn cách mã hóa tin nhắn khi lưu local, và cách quản lý khóa.

**Câu hỏi cần trả lời:**
1. Thuật toán: AES-256-GCM (vừa mã hóa vừa chống sửa dữ liệu). Cách sinh IV/nonce (không được dùng lại), lưu nonce và auth tag ở đâu.
2. Mã hóa ở mức nào:
   - **Toàn bộ DB:** SQLCipher, hoặc cơ chế tương đương nếu dùng DB khác.
   - **Từng trường:** chỉ mã hóa nội dung tin và tên người gửi.
   - Nêu đánh đổi: mã hóa từng trường thì không search hay index được nội dung.
3. Quản lý khóa:
   - Lưu khóa ở đâu: OS keychain (macOS Keychain, Windows DPAPI), biến môi trường, hay KMS (AWS/GCP).
   - Envelope encryption: dùng DEK để mã hóa dữ liệu, KEK để mã hóa DEK.
   - Xoay khóa (key rotation), và cách đọc lại dữ liệu đã mã hóa bằng khóa cũ (lưu `key_version`).
4. Media và file đính kèm có mã hóa không? Session và token của Zalo/WhatsApp lưu thế nào cho an toàn?
5. Ảnh hưởng đến hiệu năng khi mã hóa và giải mã khoảng 100k tin nhắn.

**Việc cần làm:**
- Viết PoC module `crypto` với hai hàm `encrypt(plaintext) -> {ciphertext, iv, tag, keyVersion}` và `decrypt(...)`, có unit test.
- PoC lưu và đọc tin nhắn đã mã hóa trong DB local.
- Benchmark nhanh.

**Kết quả cần nộp:** file research, module PoC kèm test, đề xuất cách quản lý khóa.

**Hoàn thành khi:** test chứng minh được ba điều: giải mã đúng; nếu ciphertext bị sửa thì giải mã báo lỗi; vẫn đọc được dữ liệu cũ sau khi xoay khóa.

**Ước lượng:** 2 ngày

---

## R5. Data model chung cho tin nhắn

*Task này mình thêm vào. Nếu không có nó, R1, R2, R6 và R7 mỗi task sẽ tự định nghĩa format riêng.*

**Mục tiêu:** thống nhất một schema chung cho tin nhắn từ mọi kênh.

**Việc cần làm:**
- Định nghĩa các entity `Channel`, `Conversation`, `Contact`, `Message`, `Attachment`.
- Định nghĩa các trường bắt buộc: `source` (zalo/whatsapp), `external_id`, `conversation_id`, `sender`, `direction`, `type`, `content`, `sent_at`, `raw` (JSON gốc).
- Định nghĩa unique key để loại trùng: `(source, external_id)`.

**Kết quả cần nộp:** file schema và bảng ánh xạ field của Zalo và WhatsApp sang schema này.

**Ước lượng:** 0,5–1 ngày (sau R1 và R2)

---

## R6. Margince: push và pull dữ liệu

**Mục tiêu:** biết cách đưa dữ liệu chat vào Margince CRM và kéo dữ liệu từ Margince về.

**Câu hỏi cần trả lời:**
1. Margince có API không: REST, GraphQL hay chỉ có import? Tài liệu nằm ở đâu? Cần hỏi ai để có quyền truy cập?
2. Xác thực: API key hay OAuth? Phân quyền thế nào?
3. **Push:** tin nhắn hoặc hội thoại nên vào entity nào (contact, activity, note, deal)? Cách tìm contact theo số điện thoại hoặc Zalo ID, và cách tạo mới nếu chưa có (upsert).
4. **Pull:** lấy danh sách contact về để ghép với người chat. Có webhook khi dữ liệu thay đổi không, hay phải polling? Có cách nào chỉ lấy phần thay đổi (incremental), ví dụ lọc theo `updated_since`?
5. Rate limit, phân trang, mã lỗi. Có idempotency key không, để kết hợp với outbox ở R3?

**Việc cần làm:**
- Đọc tài liệu API của Margince. Nếu thiếu tài liệu, liên hệ team Margince.
- PoC: tạo hoặc cập nhật một contact và gắn một activity hoặc note chứa nội dung chat; lấy danh sách contact về.

**Kết quả cần nộp:** file research, danh sách endpoint sẽ dùng, mapping từ data model ở R5 sang entity của Margince, PoC.

**Hoàn thành khi:** PoC push và pull chạy được trên môi trường test của Margince. Giới hạn của API được ghi lại đầy đủ.

**Ước lượng:** 2 ngày

---

## R7. Google Sheet: đẩy dữ liệu và thiết kế format

**Mục tiêu:** đẩy tin nhắn hoặc báo cáo vào Google Sheet theo một format thống nhất.

**Câu hỏi cần trả lời:**
1. Xác thực: dùng Service Account (share sheet cho email của service account) hay OAuth của người dùng?
2. Google Sheets API v4:
   - `spreadsheets.values.append` để thêm dòng.
   - `values.update` để sửa dòng.
   - `batchUpdate` để định dạng: header, freeze dòng đầu, độ rộng cột, định dạng ngày, data validation, conditional format.
3. Quota (số request mỗi phút cho mỗi project và mỗi user), cách gom batch để không vượt quota. Giới hạn 10 triệu ô mỗi spreadsheet.
4. Làm sao để không bị trùng dòng khi outbox gửi lại: lưu `message_id` trong một cột và kiểm tra trước, hay lưu số dòng đã ghi?
5. **Thiết kế format sheet** (cần chốt với PO). Đề xuất:

   | Cột | Nội dung |
   |---|---|
   | A | Thời gian (`sent_at`, timezone VN) |
   | B | Kênh (Zalo/WhatsApp) |
   | C | Hội thoại / Nhóm |
   | D | Người gửi |
   | E | Chiều (Đến/Đi) |
   | F | Loại (text/ảnh/file) |
   | G | Nội dung |
   | H | Link đính kèm |
   | I | Message ID (dùng để loại trùng, có thể ẩn) |

   Cũng cần chốt cách chia sheet: một tab cho mỗi kênh, mỗi tháng, hay mỗi khách hàng?

**Việc cần làm:**
- PoC: tạo sheet mẫu, áp dụng format bằng `batchUpdate`, append 100 tin theo batch, chạy lại để kiểm tra không bị trùng.

**Kết quả cần nộp:** file research, sheet template mẫu, PoC.

**Hoàn thành khi:** sheet mẫu được PO đồng ý, và PoC append 100 tin mà không vượt quota và không tạo dòng trùng.

**Ước lượng:** 1–2 ngày

---

## Tổng hợp

| ID | Task | Phụ thuộc | Ước lượng |
|---|---|---|---|
| R1 | Zalo (`zca-js`) | – | 2–3 ngày |
| R2 | WhatsApp API | – | 2–3 ngày |
| R3 | Outbox pattern | – | 1–2 ngày |
| R4 | Mã hóa và lưu local | R5 | 2 ngày |
| R5 | Data model chung | R1, R2 | 0,5–1 ngày |
| R6 | Margince push/pull | R3, R5 | 2 ngày |
| R7 | Google Sheet | R3, R5 | 1–2 ngày |

**Tổng:** khoảng 11–15 ngày công. Nếu 2–3 dev làm song song thì mất khoảng 1–1,5 tuần.

**Rủi ro lớn nhất cần báo sớm cho PO:** cả `zca-js` và Baileys đều là thư viện không chính thức, nên có nguy cơ tài khoản bị khóa. Ngoài ra, WhatsApp Cloud API chính thức không cho kéo lịch sử tin nhắn.

Nếu bạn muốn, mình có thể chuyển phần này thành ticket trên GitHub, mỗi task R1–R7 một issue.