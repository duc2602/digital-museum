# ADR-015: Giữ NestJS/React cho MVP

Trạng thái: chấp thuận theo chỉ đạo cuối của chủ dự án trong phiên triển khai 07/11/2026.

- Giữ NestJS/TypeScript, React/Vite, Prisma/PostgreSQL, MinIO và Redis/BullMQ.
- Hủy việc chuyển Python. Các tệp Python thử nghiệm đã được gỡ; API Docker vẫn dùng Node.
- Backlog `docs/agile/product-backlog.md` US01–US12 là phạm vi chức năng MVP.
- Bản nháp lưu riêng với hồ sơ kiểm kê; chỉ bản nháp được sửa. Các phiên bản từ APPROVED phải sao chép thành nháp mới.
- Public đọc snapshot publication từ PostgreSQL, không cache public responses/media, nên gỡ nội dung phản ánh ngay.
- Công việc media được ghi vào bảng `media_jobs` cùng giao dịch finalize, worker lấy bằng FOR UPDATE SKIP LOCKED. Redis vẫn phục vụ system jobs; việc xác minh media không bị mất khi Redis gián đoạn.
- JPG/PNG được kiểm checksum, kích cỡ, magic bytes và giải mã toàn bộ bằng sharp; ảnh được re-encode vào key processed riêng. Không tuyên bố đây là một dịch vụ antivirus tổng quát.
- ADMIN có thể cấp các role REVIEWER/PUBLISHER nhưng không tự có quyền nghiệp vụ của các role này. Người tạo không tự duyệt.

## Mở rộng theo PowerPoint và đề bài gốc

Runtime giữ nguyên. Media mở rộng IMAGE/VIDEO/AUDIO/PDF/MODEL; FFmpeg kiểm tra/chuyển mã audio/video, PDF được parse bằng pdf-lib và mô hình là GLB tự chứa. Nội dung vi/en xuất bản độc lập; metadata lịch sử là snapshot trong revision. Bộ sưu tập/câu chuyện có quy trình duyệt, liên kết hiện vật/tài nguyên. CSV nhập dòng hợp lệ và báo lỗi; báo cáo đếm lượt truy cập API public; cấu hình public có quyền system:configure riêng cho admin. Xem `../powerpoint-coverage.md` và `../api/integration.md`.
