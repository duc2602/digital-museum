# Phạm vi nội dung: Bảo tàng lịch sử/quân sự Việt Nam

## Quyết định của chủ dự án

Chủ đề chính là lịch sử và quân sự Việt Nam. 

Đề bài gốc vẫn là Museum Digital CMS: quản lý tập trung hồ sơ hiện vật cùng ảnh, video, âm thanh và mô hình 3D; kiểm duyệt và xuất bản đa kênh. PowerPoint `Museum_Digital_CMS_10_slides_final-1.pptx` cung cấp backlog và kế hoạch chi tiết. Quyết định runtime giữ NestJS/React tại ADR-015.

## Hệ thống danh mục và thuật ngữ phù hợp

- **Giai đoạn lịch sử:** các thời kỳ được xác định bằng nhãn, mô tả và khoảng niên đại trong hồ sơ.
- **Chiến dịch / sự kiện:** ví dụ Chiến dịch Điện Biên Phủ, Chiến dịch Hồ Chí Minh; liên kết hiện vật có tư liệu chứng minh.
- **Loại hiện vật:** quân trang, trang bị, phương tiện, huân/huy chương, thư từ/nhật ký, bản đồ, ảnh tư liệu và tài liệu lưu trữ.
- **Nhân vật / đơn vị:** nhân vật lịch sử, đơn vị quân đội, tổ chức liên quan đến hiện vật.
- **Địa điểm:** địa danh, di tích, khu vực diễn ra sự kiện hoặc nguồn sưu tầm.
- **Chất liệu:** kim loại, giấy, vải, gỗ và các chất liệu liên quan.

Danh mục/thuật ngữ là hệ thống phân loại. Tệp số được quản lý tập trung trong Kho tài nguyên và liên kết với hiện vật, bộ sưu tập hoặc câu chuyện trưng bày.

## Tài nguyên số định hướng triển khai

| Loại | Nội dung minh họa |
|---|---|
| Ảnh | Ảnh hiện vật, ảnh tư liệu, bản đồ, thư từ, nhật ký, quân trang |
| Video | Phim tư liệu, giới thiệu hiện vật, phỏng vấn nhân chứng |
| Âm thanh | Thuyết minh, lời kể nhân chứng, bản ghi tư liệu có nguồn |
| 3D | Mô hình hiện vật có sẵn, xoay/phóng to bằng trình xem web |

Mỗi tài nguyên cần tên, mô tả/chú thích, nguồn, người tạo/đơn vị cung cấp, thông tin quyền sử dụng và liên kết hiện vật. Metadata hiện vật nên có mã kiểm kê, tên, giai đoạn/niên đại, sự kiện/địa điểm liên quan, chất liệu, kích thước và nguồn tiếp nhận.

## Trạng thái hiện tại

Đã bổ sung kho ảnh/video/âm thanh/PDF/GLB, metadata lịch sử/quân sự, bộ lọc, bộ sưu tập/câu chuyện, nhập CSV, publication vi/en, báo cáo và chế độ trưng bày. Xem `powerpoint-coverage.md` để đối chiếu PB01–PB15.

Seed `db:seed:history` bổ sung hồ sơ VN-HIS-001–006, chuyên đề Ký ức người lính và các tài nguyên minh họa tự tạo. Dữ liệu demo tổng quát trước đây và các chỉnh sửa của người dùng được giữ nguyên.
