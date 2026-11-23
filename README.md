# Museum Admin

**Chủ đề nội dung:** bảo tàng lịch sử/quân sự Việt Nam. Xem [phạm vi nội dung và hệ phân loại](docs/domain-history-military.md). Kho tài nguyên được định hướng cho ảnh tư liệu, video, âm thanh thuyết minh/nhân chứng và mô hình 3D của hiện vật.

Monorepo quản trị bảo tàng: React/Vite (web), NestJS (API), PostgreSQL, Redis và MinIO. Cả nhóm dùng Docker Compose để chạy cùng một bộ dịch vụ.

## Cấu trúc

- apps/web/: giao diện React/Vite, đóng gói thành Nginx image.
- apps/api/: API NestJS, Prisma schema, migrations, worker và seed.
- infra/docker/docker-compose.yml: cấu hình toàn bộ stack.
- tools/docker-helper/: cấu hình MinIO cho Docker.
- docs/: tài liệu kiến trúc, Agile và phối hợp nhóm.

## Yêu cầu

- Docker Desktop đã mở và Docker Engine đang chạy.
- Node.js 22.12 trở lên.
- pnpm 12.

## Cài đặt và chạy lần đầu

Mở PowerShell tại thư mục gốc D:\CNPM. Tạo file .env riêng từ mẫu, chỉ khi chưa có để tránh ghi đè cấu hình hiện tại:

~~~powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
~~~

Trong .env, đặt ADMIN_EMAIL là email đăng nhập quản trị và ADMIN_PASSWORD là mật khẩu dài ít nhất 12 ký tự. Không commit .env; không đưa mật khẩu thật vào .env.example.

Cài dependencies và khởi động:

~~~powershell
pnpm install
pnpm start
~~~

pnpm start nạp .env ở thư mục gốc rồi dựng và chạy stack qua Docker Compose. Giữ terminal mở khi xem log. Truy cập:

- Web: http://localhost:8080
- API health: http://localhost:3000/health
- MinIO Console: http://localhost:9001

### Tạo tài khoản quản trị đầu tiên

Sau khi các container đã chạy, mở terminal PowerShell thứ hai tại D:\CNPM và chạy seed:

~~~powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml exec api pnpm --filter @museum/api db:seed
~~~

Seed thành công sẽ báo Admin account ready. Đăng nhập bằng email đầy đủ trong ADMIN_EMAIL và mật khẩu trong ADMIN_PASSWORD. Đây là bước tạo tài khoản ban đầu; Compose không tự tạo tài khoản khi khởi động.

Nếu seed báo thiếu ADMIN_EMAIL hoặc ADMIN_PASSWORD, kiểm tra file D:\CNPM\.env, rồi tạo lại API để nạp cấu hình:

~~~powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml up -d --force-recreate api
docker compose --env-file .env -f infra/docker/docker-compose.yml exec api pnpm --filter @museum/api db:seed
~~~

Seed chỉ tạo admin bootstrap khi database chưa có admin. Nếu đã có admin, seed sẽ bỏ qua tạo admin mới để người khác không thể đổi ADMIN_EMAIL trong .env rồi tự cấp quyền admin trên database đã khởi tạo. Seed hiện không thay mật khẩu nếu user cùng email đã tồn tại.

## Tài khoản, đăng ký và quyền

Hiện chưa có chức năng tự đăng ký công khai. Tài khoản được tạo riêng cho từng người trong phần quản lý người dùng; không dùng chung một tài khoản admin và không gửi file .env thật cho thành viên khác.

Các vai trò được seed vào database:

- ADMIN: quản trị tài khoản, phân công và danh mục; có thể cấp vai trò quản lý, REVIEWER và PUBLISHER. Quyền duyệt/xuất bản chỉ có sau khi được gán các vai trò riêng.
- MANAGER (Quản lý nội dung): quản lý hồ sơ và tài khoản thường; không thể cấp MANAGER/ADMIN, xem hoặc sửa tài khoản quản lý khác.
- EDITOR (Biên tập viên): đọc và sửa danh mục/hồ sơ; không quản lý tài khoản.
- REVIEWER (Kiểm duyệt viên): xem và duyệt/trả lại nội dung; không được tự duyệt bản do mình tạo.
- PUBLISHER (Truyền thông): xuất bản/gỡ nội dung đã duyệt, cấp và tải QR.

Chỉ ADMIN có quyền role:grant-manager. Server kiểm tra quyền khi đọc danh sách, tạo tài khoản và đổi vai trò, nên gửi trực tiếp API request cũng không cho phép user thường tự nâng quyền. Với database dùng chung, admin tạo tài khoản riêng rồi giao MANAGER hoặc EDITOR cho từng người. File .env.example để trống ADMIN_EMAIL và ADMIN_PASSWORD; chỉ người tin cậy khởi tạo database mới điền hai giá trị này để chạy seed lần đầu. Nếu từng máy chạy database riêng, tài khoản bootstrap chỉ có quyền admin trên database local của máy đó.

API kiểm tra quyền ở server. Các API quản lý user yêu cầu session hợp lệ và user:manage; khi gán vai trò, server từ chối cấp quyền mà người thao tác không có. Vai trò editor không có quyền user:manage, nên không thể tự gọi API để nâng mình thành admin. Admin quản lý user và vai trò trong phạm vi các quyền admin đang có. Mọi thay đổi user được ghi audit event.

Mật khẩu được lưu dạng hash, không xem lại được mật khẩu gốc. Không chia sẻ .env hoặc mật khẩu admin với nhóm qua GitHub; mỗi máy dùng .env riêng.

## Các lệnh thường dùng

Chạy hoặc dựng lại stack:

~~~powershell
pnpm start
~~~

Xem trạng thái:

~~~powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml ps
~~~

Xem log API:

~~~powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml logs api --tail 100
~~~

Liệt kê tài khoản đang hoạt động (không hiện password hash):

~~~powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T postgres psql -U museum -d museum -c "SELECT u.email, u.display_name, u.status, COALESCE(string_agg(r.code, ', '), 'chưa có vai trò') AS roles FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id WHERE u.deleted_at IS NULL GROUP BY u.id ORDER BY u.created_at;"
~~~

Dừng stack nhưng giữ dữ liệu:

~~~powershell
pnpm stop
~~~

Cảnh báo: lệnh sau xóa cả các volume dữ liệu phát triển (PostgreSQL, Redis, MinIO):

~~~powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml down -v
~~~

PostgreSQL trong Docker được ánh xạ ra cổng host 5433, tránh xung đột với PostgreSQL local cổng 5432. API kết nối PostgreSQL, Redis và MinIO qua mạng nội bộ Docker.

Compose dùng image MinIO từ kho Bitnami Legacy cho development; image này không còn được cập nhật. Production nên dùng S3 hoặc image đã được tổ chức kiểm duyệt.

## Build và kiểm tra

~~~powershell
pnpm build
pnpm test
pnpm --filter @museum/api test:e2e
pnpm lint
~~~

## Phạm vi hiện tại

Hệ thống có session cookie HttpOnly, RBAC đa vai trò, tài khoản/phân công, cấu hình bảo tàng, catalog/term, hồ sơ với optimistic locking, metadata lịch sử–quân sự, soft archive và audit. **Kho tài nguyên số** quản lý ảnh JPG/PNG ≤10 MB, video MP4/WebM ≤100 MB, MP3/WAV/OGG/PDF ≤25 MB và GLB tự chứa ≤50 MB. Audio/video tối đa 30 phút, được worker FFmpeg kiểm tra/chuẩn hóa; ảnh được giải mã/re-encode, PDF được parse, GLB được kiểm cấu trúc và chặn tài nguyên ngoài.

**Biên tập & xuất bản** hỗ trợ bản nháp vi/en, caption/alt/thứ tự, metadata snapshot, gửi/rút/duyệt/trả lại, publish/unpublish, QR và so sánh/khôi phục thành nháp mới. **Bộ sưu tập & câu chuyện** liên kết hiện vật và tài nguyên với quy trình duyệt riêng. **Nhập CSV** có xem trước/lỗi theo dòng, chỉ nhập dòng hợp lệ. **Báo cáo truy cập** có lượt đọc, mở URL QR, trưng bày, top nội dung và số tài nguyên theo loại.

Trang khách không cần đăng nhập: http://localhost:8080/public. Chi tiết `/public/<artifactId>`, QR `/qr/<token>`, màn hình tương tác `/display` và `/display/<artifactId>`. Dùng `?lang=en` để xem tiếng Anh. Public đọc snapshot đang xuất bản; media chỉ có thể đọc khi đang được publication hoặc bộ sưu tập công khai sử dụng. Tìm kiếm PostgreSQL hỗ trợ loại, giai đoạn, khoảng năm, collection và locale. Xem [bảng đối chiếu PowerPoint](docs/powerpoint-coverage.md). Vé/thanh toán, AI phân loại, quét 3D và ứng dụng mobile native nằm ngoài phạm vi.

### Demo luồng hoàn chỉnh

Để có sẵn dữ liệu, ảnh và các trạng thái workflow, chạy `docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api db:seed:demo`. Seed in mật khẩu cho tài khoản demo mới; hướng dẫn từng hồ sơ và vai trò nằm tại [docs/demo-guide.md](docs/demo-guide.md). Các bản ghi hiện có được giữ nguyên khi chạy lại.

Sau đó chạy `docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api db:seed:history` để có dữ liệu lịch sử/quân sự Việt Nam, câu chuyện trưng bày, bản Việt–Anh và các tệp minh họa đủ 5 loại. Âm thanh/clip/GLB/PDF mẫu được ghi rõ là tệp kiểm thử hoặc minh họa, không phải tư liệu lịch sử đã xác thực.

Để thêm 35 hồ sơ có ảnh tham khảo/minh họa về hiện vật/quân sự Việt Nam, chạy `docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api db:seed:military-media`. Lệnh này yêu cầu đã chạy `db:seed` và `db:seed:demo`. Hai mươi hồ sơ đầu tải ảnh từ Wikimedia Commons với nguồn, tác giả và giấy phép được lưu kèm; 15 hồ sơ quân sự/vũ khí tiếp theo dùng tranh minh họa tự tạo trong CMS. Video YouTube được nhúng, không tải lại. Đây là dữ liệu tham khảo/demo; hãy kiểm chứng thông tin và provenance với bảo tàng trước khi dùng chính thức. Mã hồ sơ đã có sẽ được giữ nguyên khi chạy lại.

1. ADMIN tạo các tài khoản EDITOR, REVIEWER, PUBLISHER riêng tại **Người dùng**. Có thể gán nhiều vai trò nhưng người tạo không được tự duyệt.
2. EDITOR tạo hồ sơ trong **Hồ sơ hiện vật**. Hồ sơ mặc định giao cho người tạo; ADMIN/MANAGER có thể chuyển phân công tại **Biên tập & xuất bản**.
3. Người được giao tải ảnh; chờ trạng thái **Sẵn sàng**. Điền nháp và chọn ảnh, caption, alt text; có thể lưu nháp thiếu nội dung.
4. Gửi duyệt yêu cầu tiêu đề, tên công khai, loại, nội dung và ảnh có alt text. Bản chờ duyệt bị khóa; có thể rút hoặc được trả lại kèm lý do.
5. REVIEWER chấp thuận; PUBLISHER xuất bản và cấp/tải QR. Mở trang khách để xem/tìm kiếm.
6. Gỡ xuất bản cần lý do. URL QR giữ nguyên và hiển thị thông báo. Muốn sửa bản đã duyệt trở đi phải sao chép thành nháp mới, duyệt lại; publication cũ thành SUPERSEDED khi thay thế.

### Kiểm tra tích hợp và backup

```powershell
pnpm backup
pnpm backup:schedule
pnpm restore:check
docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api test:acceptance
pnpm exec playwright install chromium
pnpm test:browser
```

Acceptance test tự tạo database/bucket riêng, chạy upload → workflow → publish → QR → gỡ và xóa dữ liệu thử sau khi kết thúc. Thêm `--load` khi chạy `node apps/api/test/content.acceptance.mjs --load` trong container để đo 1.000 nội dung, 20 khách đồng thời, 5 phút. Kết quả đo và phạm vi kiểm chứng nằm tại `docs/verification.md`. Backup DB + ảnh lưu ở `backups/`, giữ 7 bản, không đưa lên Git; restore-check phục hồi vào database/volume cách ly.

## Quy trình Agile và cùng phát triển

Kế hoạch Scrum 4 sprint/8 tuần, Product Backlog, Definition of Done và hướng dẫn phát hành/rollback nằm tại docs/agile/README.md.

Quy ước branch/PR nằm tại CONTRIBUTING.md; cách phối hợp 3 người tại docs/team/README.md. CI chạy lint, test và build khi tạo PR.
