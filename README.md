# Bình Sport

Website bán đồ thể thao có xem sản phẩm 3D. Bài tập vibe coding, không bán hàng thật.

- **Giao diện:** HTML, CSS, JavaScript thuần
- **Database:** SQLite, chạy ngay trong trình duyệt (sql.js), không cần máy chủ
- **Backend:** JavaScript trong `js/core/`, dùng được cả trong trình duyệt lẫn trên máy chủ Node.js
- **Thư viện kèm sẵn:** three.js (xem 3D), sql.js (SQLite), font Baloo 2

## Xem website

- **VS Code:** mở thư mục này, bấm **Go Live**.
- **GitHub Pages:** vào Settings → Pages, chọn *Deploy from a branch*, nhánh `main`, thư mục `/ (root)`, bấm Save rồi chờ vài phút.

Không nhấp đúp `index.html`: trình duyệt chặn JavaScript dạng module khi mở file trực tiếp.

## Trang quản trị

Thêm `admin/` vào cuối địa chỉ web. Tài khoản dùng thử: `admin` / `binhsport`.

Mỗi trình duyệt có một bản dữ liệu riêng: đơn hàng và chỉnh sửa chỉ hiện trên trình duyệt đã tạo ra chúng.
Muốn mọi người cùng thấy phần chỉnh sửa (giá, YouTube, nội dung…):

1. Trong quản trị, vào **Cài đặt → Tải file dữ liệu**.
2. Chép file `shop.db` vừa tải đè lên `assets/db/shop.db`.
3. Đưa lên GitHub.

Khi file này đổi, trình duyệt của mọi người chuyển sang dữ liệu mới; đơn hàng thử đã lưu trong trình duyệt sẽ mất.

## Chạy bằng máy chủ Node.js (không bắt buộc)

Dùng khi muốn đơn hàng của mọi khách lưu chung một chỗ. Cần Node.js 24 trở lên, không cần `npm install`.

| Việc | Lệnh |
|---|---|
| Chạy, rồi mở http://localhost:3000 | `node server/server.js` hoặc nhấp đúp `chay-web.bat` |
| Kiểm thử tự động | `node --test server/test/` |
| Sao lưu database | `node server/backup.js` |
| Tạo lại `assets/db/shop.db` | `npm run build-web` |

Tài khoản quản trị của bản này nằm trong `data/tai-khoan-admin.txt`, tạo ngẫu nhiên ở lần chạy đầu.

## Thư mục

| Thư mục | Nội dung |
|---|---|
| `*.html`, `css/`, `js/` | Trang khách hàng, bắt đầu từ `index.html` |
| `js/core/` | Xử lý sản phẩm, đơn hàng, tài khoản, quản trị |
| `js/browser-db.js` | SQLite trong trình duyệt |
| `admin/` | Trang quản trị |
| `assets/` | Ảnh, mẫu 3D, font, thư viện, dữ liệu ban đầu |
| `server/` | Máy chủ Node.js, cấu trúc database, kiểm thử |
| `File Spec/`, `Images/`, `scripts/` | Kế hoạch, mẫu 3D gốc, logo, script tạo mẫu 3D |
