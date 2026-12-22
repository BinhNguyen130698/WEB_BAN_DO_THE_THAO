# Bình Sport

Website bán đồ thể thao có xem sản phẩm 3D. Bài tập vibe coding, không bán hàng thật.

- **Giao diện:** HTML, CSS, JavaScript thuần
- **Backend:** Node.js, chỉ dùng module có sẵn (không cần `npm install`)
- **Database:** SQLite (`data/shop.db`)
- **Thư viện kèm sẵn:** three.js (xem 3D), font Baloo 2

## Chạy website

Cần Node.js bản 24 trở lên. Mở terminal trong thư mục này:

```
node server/server.js
```

Hoặc: nhấp đúp `chay-web.bat`, hoặc mở thư mục này bằng VS Code rồi bấm F5.

**Dùng nút Go Live của VS Code:** máy chủ phải đang chạy trước. File `index.html` ở thư mục ngoài cùng sẽ tự chuyển sang http://localhost:3000. Khi mở thư mục, VS Code có thể hỏi cho phép chạy tác vụ tự động: chọn Allow để máy chủ tự bật.

Mở http://localhost:3000. Lần chạy đầu, máy chủ tự tạo database và nạp 35 sản phẩm từ `File Spec`.

## Trang quản trị

Mở http://localhost:3000/admin. Tên đăng nhập và mật khẩu nằm trong `data/tai-khoan-admin.txt`, được tạo ngẫu nhiên ở lần chạy đầu. Đổi mật khẩu trong mục Cài đặt.

Muốn tự đặt mật khẩu ngay từ đầu (PowerShell):

```
$env:ADMIN_PASSWORD = "mật khẩu của bạn"; node server/server.js
```

## Lệnh khác

| Việc | Lệnh |
|---|---|
| Kiểm thử tự động | `node --test server/test/` |
| Sao lưu database | `node server/backup.js` |
| Xem trên điện thoại cùng Wi-Fi | `$env:HOST = "0.0.0.0"; node server/server.js` |
| Đổi cổng | `$env:PORT = "8080"; node server/server.js` |
| Làm lại từ đầu | Tắt máy chủ, xóa thư mục `data`, chạy lại (mất hết đơn hàng) |
| Chụp lại ảnh sản phẩm | Mở http://localhost:3000/cong-cu/anh trên máy chạy web |

Nội dung trong `File Spec` chỉ được nạp **một lần** khi tạo database. Sau đó sửa trong trang quản trị.

## Thư mục

| Thư mục | Nội dung |
|---|---|
| `server/` | Máy chủ, API, cấu trúc database, kiểm thử |
| `public/` | Trang khách hàng, mẫu 3D, ảnh |
| `admin/` | Trang quản trị |
| `File Spec/` | Kế hoạch và nội dung các trang |
| `Images/`, `scripts/` | Mẫu 3D gốc, logo, script tạo mẫu 3D |
