# Kết quả kiểm chứng MVP — 07/11/2026

## Phạm vi

Đề bài gốc Museum Digital CMS, PB01–PB15 trong PowerPoint, chủ đề lịch sử/quân sự Việt Nam; runtime NestJS/React theo ADR-015. Bản hiện tại mở rộng phạm vi MVP cũ, gồm multimedia, bộ sưu tập, CSV, song ngữ, cấu hình và báo cáo. Xem `powerpoint-coverage.md`.

## Kiểm tra tự động đã chạy

| Kiểm tra | Kết quả |
|---|---|
| `pnpm build` | API và web build thành công; OpenAPI types được sinh lại |
| `pnpm test` | 19 tests / 8 files đạt |
| `pnpm --filter @museum/api test:e2e` | 2 tests đạt |
| `pnpm lint` | API và web không lỗi/cảnh báo |
| `test:acceptance` trong API container | Đạt trên PostgreSQL/MinIO/Redis thật, database/bucket riêng |
| Playwright Chromium + Microsoft Edge | 16 tests đạt, tại 360×800 và 1366×900 |

Acceptance test kiểm tra: tạo user/role; hồ sơ giao cho tác giả; editor khác bị chặn sửa/upload; presigned PUT và worker full-decode/checksum; ảnh riêng không public; lưu revision; pending bị khóa; từ chối stale version/self-review kể cả người tạo có REVIEWER; lý do trả lại/gỡ; xuất bản; QR SVG; public search/detail/image; gỡ làm QR và ảnh ngừng public; sao chép duyệt lại; publication mới thay bản cũ thành SUPERSEDED, hai lệnh publish đồng thời không deadlock và chỉ còn một bản public; tài khoản khóa mất phiên; logout kết thúc phiên.

Playwright kiểm tra: public không cần login, không có kết quả, QR không tồn tại, truy cập workspace quản trị; **tải ảnh từ trình duyệt qua MinIO**, chờ READY, nhập nội dung/caption/alt, lưu nháp, gửi duyệt và rút yêu cầu. Kiểm tra không có pageerror và không tràn ngang trên các viewport. Fixture UI được soft archive sau test; lịch sử audit được giữ theo quy tắc append-only.

Phạm vi kiểm thử mở rộng:

- Upload và xử lý thật IMAGE/VIDEO/AUDIO/PDF/MODEL; ffprobe/FFmpeg, GLB self-contained, PDF parsing, HTTP Range 206 và 416.
- Cập nhật metadata tài nguyên có ownership/version; chặn xóa tài nguyên còn được revision/collection sử dụng.
- Xuất bản riêng vi/en, bộ lọc giai đoạn/khoảng năm/collection, metadata inventory và title tiếng Anh.
- Bộ sưu tập/câu chuyện được gửi/duyệt/xuất bản; gỡ collection làm tài nguyên chỉ thuộc collection ngừng public.
- CSV dấu phẩy/chấm phẩy, Unicode, quoted commas, preview không ghi, lỗi theo dòng, duplicate và commit chỉ dòng hợp lệ.
- Báo cáo đúng quyền; cấu hình public museum chỉ admin có system:configure, chặn stale version.
- Browser mở Kho tài nguyên, GLB có `loaded=true`, video thực sự phát (`currentTime>0`), audio/video đọc được duration, PDF link, tiếng Anh, exhibition mode, collections, CSV preview, reports và cấu hình.

## Đo tải public search

- Môi trường: Docker Desktop Linux containers trên Windows, Intel Core i5-9300HF @ 2.40 GHz, 8 logical CPUs, RAM cấp cho Docker khoảng 8 GiB.
- Dữ liệu: 1.000 publication thử nghiệm với nội dung tiếng Việt, cộng fixture workflow của acceptance.
- Endpoint: `GET /public/artifacts?q=văn hóa`, phiên bản mở rộng trả tối đa 100 kết quả kèm metadata/cover URL; HTTP đến API trong mạng container, không gồm độ trễ Internet/browser/CDN.
- 20 client đồng thời, thời gian 300 giây, nghỉ 10 ms/client giữa các request.
- Lần đo bản mở rộng: 82.903 request; **0 lỗi**; **p95 = 112 ms**, đạt mục tiêu p95 ≤ 2 giây trên cấu hình đo này. Kết quả cũ của API ảnh-only (117.421 request, 81 ms) không được dùng thay cho kết quả bản mở rộng.
- Chạy lại: `docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api node apps/api/test/content.acceptance.mjs --load`.

## Backup và restore drill

- Đã chạy `pnpm backup`, archive nằm ngoài volume nguồn trong `backups/` (gitignored).
- Đã chạy `pnpm restore:check`: phục hồi PostgreSQL vào DB tạm và object archive vào Docker volume tạm, sau đó xóa môi trường thử.
- Manifest kiểm checksum SHA-256 và số lượng user/artifact/audit/media/revision.
- Lần diễn tập bản mở rộng: backup `2026-11-07T12-19-05.974Z`, phục hồi 7 users, 48 hồ sơ (gồm fixture đã archive), 290 audit events, 51 media, 43 revisions, 1 collection, 11 publication records, 20 lượt truy cập và 112 file object-store; đối chiếu đạt, thời gian 4,137 giây. Không ghi đè DB/volume đang dùng.
- Task Windows `MuseumCMS-DailyBackup-718a64d0` đã đăng ký lúc 02:00 hằng ngày cho đường dẫn project trên máy demo. Docker Desktop và user session phải hoạt động; script giữ tối đa 7 backup hoàn tất. Việc tích lũy đủ 7 ngày phụ thuộc lịch sử chạy thực tế, không tạo giả 7 bản trong một lần kiểm tra.

## Tái lập

CI chạy install/lint/unit/build/e2e, dựng Compose, acceptance với DB mới từ migration và browser tests. Test API không sửa/xóa dữ liệu bảo tàng đang dùng. CI chưa được chạy trên GitHub trong phiên local; các kết quả ở trên là lệnh đã chạy tại máy demo.
