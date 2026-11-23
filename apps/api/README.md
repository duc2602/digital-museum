# Museum Admin API

NestJS API với Prisma/PostgreSQL, BullMQ/Redis và MinIO. MVP có session
authentication, RBAC, catalog/term, phân công hồ sơ, media, revision, workflow,
publication và QR. `ContentModule` tách route admin có session/permission khỏi
route public chỉ đọc snapshot publication. Upload được xác minh/chuẩn hóa bởi worker
qua job DB bền vững; BullMQ tiếp tục phục vụ system jobs. Cấu hình
`ADMIN_EMAIL`/`ADMIN_PASSWORD`, chạy migration rồi gọi `pnpm db:seed` để tạo
tài khoản quản trị đầu tiên. Hướng dẫn chạy monorepo và test nằm trong
[README dự án](../../README.md).

`pnpm test:acceptance` cần DATABASE_URL/MinIO/Redis và build `dist` hiện hành.
Test tạo database + bucket riêng rồi dọn sau khi chạy, gồm kiểm tra ownership,
concurrency, ảnh riêng, pending lock, review, supersede, public search và QR.
Chạy trong Compose theo hướng dẫn README gốc để dùng đúng cấu hình kết nối.

Để thêm 20 hồ sơ mẫu lịch sử quân sự Việt Nam, chạy `pnpm db:seed` và
`pnpm db:seed:demo` trước để tạo tài khoản demo, rồi chạy
`pnpm db:seed:military-media`. Script tải ảnh JPG/PNG từ Wikimedia Commons vào
MinIO và chỉ chấp nhận giấy phép CC0, public domain, CC BY hoặc CC BY-SA; thông
tin nguồn, tác giả và giấy phép được lưu cùng media. Video được nhúng từ YouTube,
không tải lại. Đây là dữ liệu tham khảo/demo, cần xác minh nội dung và provenance
với bảo tàng trước khi dùng chính thức. Script giữ nguyên bản ghi đã tồn tại và
bỏ qua mã hiện vật đã được nạp.
