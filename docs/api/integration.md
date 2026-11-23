# API đọc nội dung cho ứng dụng và màn hình tương tác

Contract đầy đủ: `docs/api/openapi.yaml`. Qua Nginx dùng prefix `/api`, API container trực tiếp dùng path không prefix. Public endpoints không cần session; admin endpoints dùng cookie HttpOnly và quyền tương ứng.

```js
const base = 'http://localhost:8080/api';
const search = await fetch(`${base}/public/artifacts?locale=vi&q=nhật&type=Tài%20liệu&yearFrom=1946&yearTo=1954`);
const { data: items } = await search.json();
if (items.length) {
  const response = await fetch(`${base}/public/artifacts/${items[0].artifactId}?locale=vi`);
  const { data: object } = await response.json();
  // object.media: kind IMAGE/VIDEO/AUDIO/PDF/MODEL, URL, caption, altText, credits.
  // Dùng URL qua cùng origin Nginx, native audio/video, PDF link và glTF 2.0 GLB viewer.
}
```

- `GET /public/collections?locale=vi|en`: các câu chuyện đã xuất bản và tài nguyên được duyệt kèm theo.
- `GET /public/artifacts`: q, locale, type, period, yearFrom, yearTo, collectionId; trả tối đa 100 kết quả phù hợp.
- `GET /public/artifacts/:id?locale=en`: chỉ edition tiếng Anh đang xuất bản, không tự dịch/fallback bản nháp.
- `GET /public/qr/:token?locale=vi`: nội dung hiện hành hoặc thông báo không công khai.
- `GET /public/media/:id`: kiểm quyền publication/collection tại mỗi lần đọc; hỗ trợ HTTP Range cho audio/video/GLB/PDF.
- `GET /public/settings`: tên, giới thiệu, email liên hệ và locale mặc định được cấu hình công khai.
- `/display/:id?lang=vi|en`: giao diện cảm ứng/toàn màn hình, slideshow ảnh có nút bắt đầu, audio/video/3D tương tác. Đây là chế độ trưng bày web; không phải một ứng dụng mobile native riêng.

Response thành công `{ data, meta: { correlationId } }`; lỗi `{ error: { code, message, details, correlationId } }`. Media/QR SVG trả binary tương ứng. Dữ liệu nháp và tài nguyên không còn liên kết public trả 404; ứng dụng nên hiển thị trạng thái không có nội dung và không giữ cache dài hạn của file đã gỡ.
