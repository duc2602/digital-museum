# Dữ liệu mẫu và kịch bản trải nghiệm

## Mở giao diện

- Quản trị: http://localhost:8080
- Khách tham quan: http://localhost:8080/public
- Tại Tổng quan → **Truy cập nhanh**, mở Hồ sơ, Danh mục, Biên tập & xuất bản, Nội dung công khai hoặc Trang khách tham quan.
- Tất cả chữ trên giao diện sử dụng Noto Sans (font được đóng gói cùng ứng dụng, có bộ ký tự tiếng Việt).

## Tài khoản demo

Mật khẩu ngẫu nhiên được in một lần khi tạo các tài khoản mới bằng `db:seed:demo`. Không lưu mật khẩu vào tài liệu/Git. Tài khoản quản trị đang dùng giữ nguyên mật khẩu và vai trò.

| Email | Vai trò | Dùng để thử |
|---|---|---|
| editor@museum.demo.test | EDITOR | Sửa/tải ảnh hồ sơ được giao, lưu nháp, gửi/rút yêu cầu |
| reviewer@museum.demo.test | REVIEWER | Chấp thuận/trả lại bản chờ duyệt |
| publisher@museum.demo.test | PUBLISHER | Xuất bản/gỡ, cấp QR, tải QR SVG |
| manager@museum.demo.test | MANAGER | Quản lý tài khoản thường, phân công hồ sơ |
| other-editor@museum.demo.test | EDITOR | Kiểm tra giới hạn: xem được nhưng không sửa hồ sơ của người khác |
| locked@museum.demo.test | EDITOR, DISABLED | Đăng nhập bị từ chối; admin có thể mở khóa để thử |

## Hồ sơ mẫu

Các hồ sơ có tiền tố **DEMO-**. Tranh minh họa được tạo riêng cho ứng dụng, không phải ảnh chụp hiện vật thật. Nội dung không phải chứng nhận xuất xứ/niên đại hoặc hồ sơ kiểm kê của một bảo tàng cụ thể.

| Mã | Hiện vật | Trạng thái nội dung lúc nạp | Người phụ trách |
|---|---|---|---|
| DEMO-001 | Trống đồng | PUBLISHED, có bản cũ SUPERSEDED | Admin hiện có |
| DEMO-002 | Bình gốm | PUBLISHED | editor@museum.demo.test |
| DEMO-003 | Đèn lồng | PUBLISHED | Admin hiện có |
| DEMO-004 | Áo dài | DRAFT chưa đủ dữ liệu | Admin hiện có |
| DEMO-005 | Khung cửi | PENDING | editor@museum.demo.test |
| DEMO-006 | Cồng chiêng | APPROVED | editor@museum.demo.test |
| DEMO-007 | Bản khắc gỗ | UNPUBLISHED, QR vẫn giữ | Admin hiện có |
| DEMO-008 | Giỏ mây | DRAFT được trả lại, có lý do trong lịch sử | editor@museum.demo.test |
| DEMO-009 | Hũ gốm | Chỉ có hồ sơ kiểm kê, chưa có revision/ảnh | Admin hiện có |

Mỗi hồ sơ DEMO-001–008 có hai ảnh toàn cảnh/cận cảnh, caption và alt text. Bản nháp Áo dài cố ý thiếu nội dung, loại hiện vật và alt text để thử kiểm tra trước gửi duyệt. Các thuật ngữ Đồ đồng, Gốm sứ, Thủ công truyền thống, Dệt may và Đồ gỗ nằm trong Danh mục chung.

## Các luồng nên thử

1. **Xem public:** mở `/public`, tìm “trống”, “gốm”, “đèn”, mở chi tiết và xem ảnh. Từ khóa không có kết quả phải hiện thông báo trống.
2. **Soạn từ đầu:** admin chọn DEMO-009 trong Biên tập & xuất bản, tải JPG/PNG, chờ Sẵn sàng, soạn bản nháp, chọn ảnh/caption/alt text. Có thể thử sai định dạng hoặc file lớn hơn 10 MB.
3. **Kiểm tra dữ liệu:** admin mở DEMO-004, sửa/lưu bản nháp. Gửi duyệt khi thiếu dữ liệu sẽ báo lỗi; bổ sung tiêu đề/tên/loại/nội dung và alt text rồi gửi lại.
4. **Duyệt/trả lại:** reviewer mở DEMO-005 và chấp thuận, hoặc trả lại kèm lý do. Đăng nhập editor để sửa/gửi lại. Khi PENDING, không được sửa trực tiếp.
5. **Rút yêu cầu:** editor mở DEMO-005 khi còn chờ duyệt và chọn Rút yêu cầu. Các mẫu sẽ thay đổi trạng thái theo thao tác của bạn.
6. **Xuất bản/QR:** publisher mở DEMO-006, xuất bản, cấp QR, tải SVG và mở URL. Nội dung mới sẽ xuất hiện trong public search.
7. **Gỡ nội dung:** publisher gỡ DEMO-001/002/003, nhập lý do. Public không trả nội dung/ảnh nữa; QR báo ngừng công khai.
8. **Phiên bản:** xem lịch sử DEMO-001; sao chép bản đã duyệt/xuất bản thành nháp mới, sửa và duyệt lại. Khi xuất bản bản mới, bản cũ thành SUPERSEDED.
9. **Phân quyền:** other-editor xem hồ sơ của editor/admin và kiểm tra không có quyền sửa/tải ảnh. Admin/manager có thể giao DEMO-009 cho editor rồi đăng nhập editor để tiếp tục.
10. **Tài khoản và archive:** admin tạo/sửa/khóa một tài khoản thử; phiên tài khoản bị khóa mất quyền. DEMO-009 chưa xuất bản có thể được lưu trữ; hồ sơ đang public phải được gỡ trước.

## Nạp lại trên máy khác

### Bộ mẫu lịch sử/quân sự mở rộng

Chạy `db:seed:history` sau `db:seed:demo`. Có thêm:

| Mã | Hồ sơ | Trạng thái khởi tạo |
|---|---|---|
| VN-HIS-001 | Nhật ký người lính | Công khai vi/en |
| VN-HIS-002 | Máy vô tuyến minh họa | Công khai vi/en, có ảnh/video/audio/PDF/GLB |
| VN-HIS-003 | Xe đạp thồ – hậu cần | Công khai vi/en |
| VN-HIS-004 | Mũ tai bèo | Chờ duyệt, giao editor demo |
| VN-HIS-005 | Bản đồ chiến dịch minh họa | Đã duyệt, giao editor demo |
| VN-HIS-006 | Huân chương minh họa | Nháp, giao admin |

Chuyên đề **Ký ức người lính và công tác hậu cần** liên kết các hồ sơ và tài nguyên. Trên public, đổi ngôn ngữ, lọc giai đoạn/niên đại/collection, mở máy vô tuyến để xem GLB và phát video. Âm thanh mẫu gồm ba âm báo để kiểm tra player, không phải thuyết minh hay bản ghi lịch sử. Có thể tải lên tệp thuyết minh thật trong Kho tài nguyên khi bạn có nguồn nội dung.

Menu **Nhập hồ sơ CSV** có tệp mẫu và kiểm tra trước nhập. Menu **Báo cáo truy cập** hiển thị lượt đọc/mở QR/trưng bày theo 7/30/90 ngày. Admin có menu **Cấu hình bảo tàng**; Reviewer/Publisher không tự có quyền cấu hình. Các nút Truy cập nhanh dẫn đến các module mới.

### Lệnh seed

```powershell
docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api db:seed:demo
docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api db:seed:history
docker compose --env-file .env -f infra/docker/docker-compose.yml exec -T api pnpm --filter @museum/api db:seed:military-media
```

Chạy lại không ghi đè nội dung, trạng thái hoặc mật khẩu đã tồn tại. Vì vậy seed không tự hoàn tác các thao tác thử của bạn. Chỉ các tài khoản/hồ sơ demo chưa có mới được thêm; tài khoản trùng email không có marker demo sẽ bị từ chối thay đổi.

## Bộ 15 hồ sơ quân sự minh họa

Sau khi chạy `db:seed:military-media`, hệ thống bổ sung 15 hồ sơ chi tiết từ bộ dữ liệu JSON:

| Mã | Hiện vật | Ghi chú |
|---|---|---|
| VN-ANC-001 | Lẫy nỏ Cổ Loa | Nỏ thần An Dương Vương |
| VN-ANC-002 | Trống đồng Ngọc Lũ | Thông tin liên lạc & nghi lễ |
| VN-MED-003 | Cọc gỗ Bạch Đằng | Chiến tranh thủy chiến |
| VN-MED-004 | Súng Hỏa hổ thời Tây Sơn | Vũ khí cận chiến |
| VN-FR-005 | Bom ba càng | Chống tăng cận chiến |
| VN-FR-006 | Súng Bazooka Việt Nam | Chế tạo năm 1947 |
| VN-FR-007 | Súng không giật SKZ-60 | Công kiên & phá lô cốt |
| VN-FR-008 | Xe đạp thồ Điện Biên Phủ | Vận tải hậu cần |
| VN-FR-009 | Lựu pháo 105mm M2A1 | Pháo binh Điện Biên Phủ |
| VN-US-010 | Súng chống tăng B41 | RPG-7 |
| VN-US-011 | Súng tiểu liên AK-47 | 7,62x39 mm |
| VN-US-012 | Tổ hợp tên lửa SAM-2 | S-75 Dvina |
| VN-US-013 | MiG-21 số hiệu 4324 | Trung đoàn Không quân 921 |
| VN-US-014 | Tàu vận tải Không số HQ-671 | Đường Hồ Chí Minh trên biển |
| VN-US-015 | Xe tăng T-54B số hiệu 843 | Tiến vào Dinh Độc Lập |

Các hồ sơ này là dữ liệu demo, chưa phải hiện vật đã kiểm kê hoặc mô hình 3D kỹ thuật. Không sử dụng hình minh họa/bom/vũ khí để huấn luyện vận hành hoặc xử lý vật nổ.
