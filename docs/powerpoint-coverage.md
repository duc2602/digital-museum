# Đối chiếu đề bài và PowerPoint

Nguồn: đề bài Museum Digital CMS do giảng viên giao và `Museum_Digital_CMS_10_slides_final-1.pptx` (10 slide). Chủ đề nội dung đã chốt: **lịch sử/quân sự Việt Nam**. Bảng này mô tả chức năng đã triển khai; việc nghiệm thu học phần và code review của nhóm vẫn do nhóm/giảng viên thực hiện.

| Mã | Nội dung PowerPoint | Triển khai |
|---|---|---|
| PB01 | Đăng nhập, phân quyền | Session cookie, user/role đa vai trò, kiểm quyền server, phân công, cấu hình bảo tàng |
| PB02 | Hồ sơ hiện vật | CRUD, mã kiểm kê duy nhất, archive, optimistic locking, metadata lịch sử/quân sự, hồ sơ Việt–Anh |
| PB03 | Kho tài nguyên | Thư viện chung; JPG/PNG, MP4/WebM, MP3/WAV/OGG, PDF và GLB; nguồn/tác giả/quyền sử dụng; worker xác minh/chuẩn hóa |
| PB04 | Tìm kiếm, bộ lọc | Từ khóa + loại hiện vật + giai đoạn + khoảng niên đại; bộ sưu tập trên public; không lộ nháp |
| PB05 | Liên kết nội dung | Tài nguyên gắn vào hiện vật, từng revision và bộ sưu tập/câu chuyện; thứ tự và chú thích |
| PB06 | Trạng thái biên tập | DRAFT → PENDING → APPROVED → PUBLISHED; rút/trả lại; UNPUBLISHED và SUPERSEDED |
| PB07 | Duyệt/phản hồi | Người tạo không tự duyệt; trả lại có lý do; lịch sử actor/thời điểm; phiên bản stale bị chặn |
| PB08 | Public và QR | Public chỉ đọc publication hiện hành; QR SVG/URL ổn định, gỡ trả thông báo |
| PB09 | Bộ sưu tập/câu chuyện | Tiêu đề, câu chuyện Việt–Anh, danh sách hiện vật/tài nguyên, quy trình gửi/duyệt/xuất bản riêng |
| PB10 | Nhập CSV | Mẫu UTF-8, xem trước, lỗi theo dòng, chặn mã trùng, nhập các dòng hợp lệ; bản ghi sai không được ghi |
| PB11 | Phiên bản | Lịch sử workflow, so sánh trường nội dung/metadata/tài nguyên, khôi phục bằng sao chép thành nháp mới và duyệt lại |
| PB12 | Việt–Anh/tiếp cận | Hai locale vi/en có quy trình duyệt và publication riêng, alt text/caption, responsive 360/1366, native audio/video controls |
| PB13 | Báo cáo | Lượt đọc nội dung, lượt mở URL QR, lượt xem trưng bày, theo ngày, top nội dung và số tài nguyên theo loại |
| PB14 | Backup/restore | Backup DB + MinIO, giữ 7 bản, lịch Windows 02:00, restore-check cách ly có checksum/số bản ghi |
| PB15 | API tích hợp | OpenAPI/typed client; API public đọc nội dung, metadata, media, collections, locale và bộ lọc |

## Yêu cầu trực tiếp của đề bài

- **Ảnh, video, âm thanh, mô hình 3D:** được quản lý trong Kho tài nguyên, không giới hạn ở ảnh như bản MVP ban đầu.
- **Kiểm duyệt và xuất bản đa kênh:** website `/public`, chế độ màn hình tương tác `/display`, API cho ứng dụng/hệ thống ngoài. Không tạo một ứng dụng mobile native riêng.
- **Mô hình 3D:** hỗ trợ GLB glTF 2.0 tự chứa, xoay/phóng to. Không có chức năng quét hiện vật thành 3D.
- **Vai trò:** ADMIN quản trị/cấu hình; EDITOR biên tập được giao; REVIEWER duyệt; PUBLISHER xuất bản; khách tham quan dùng public không cần tài khoản. MANAGER là vai trò hỗ trợ đã có. Mỗi tài khoản có thể nhiều role nhưng không tự duyệt bản mình tạo.

## Giới hạn định nghĩa số liệu

“Lượt mở URL QR” được đo tại endpoint QR; không được gọi là tổng số lần quét QR vật lý hoặc số khách duy nhất. Không thu thập IP/email của khách để tính báo cáo. Kết quả load test là số đo môi trường local được ghi trong `verification.md`, không phải SLA production.

## Luồng demo cuối kỳ mở rộng

1. Đăng nhập, tạo hồ sơ và metadata lịch sử/quân sự.
2. Tải ảnh + video/audio/PDF/GLB, chờ Sẵn sàng trong kho tài nguyên.
3. Soạn bản Việt hoặc Anh, chọn tài nguyên/caption/alt và gửi duyệt.
4. Reviewer chấp thuận hoặc trả lại; publisher xuất bản và cấp QR.
5. Tìm kiếm/lọc trên public, mở ảnh/video/audio/3D, đổi ngôn ngữ và mở chế độ trưng bày.
6. Tạo câu chuyện gồm nhiều hiện vật/tài nguyên, gửi duyệt/xuất bản.
7. Kiểm tra CSV có dòng sai, so sánh/khôi phục revision và xem báo cáo.
8. Gỡ nội dung, kiểm tra QR/media ngừng public; chạy backup và restore-check.

## Kiểm chứng

`apps/api/test/content.acceptance.mjs` tạo database/bucket riêng để kiểm thử workflow, multimedia, Range, metadata/bộ lọc, locale, bộ sưu tập/tài nguyên, CSV, báo cáo và cấu hình. `tests/browser/museum.spec.ts` kiểm giao diện Chrome/Edge ở desktop/mobile, bao gồm GLB thực sự tải được và video phát được. Chạy theo README; bản chứng minh kết quả nằm ở `docs/verification.md`.
