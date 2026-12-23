# Kế hoạch website bán đồ thể thao Bình Sport

> Phiên bản kế hoạch: 1.6 — ngày 23/12/2026 (website đã làm xong giai đoạn 1–7; trước đó: phí ship theo khu vực, đồng kiểm, đổi hàng 3 ngày, không bảo hành)
> Mục đích: **bài tập vibe coding**, không bán hàng thật.
> **Cập nhật 1.6:** web chạy được trên GitHub Pages và Go Live, không cần máy chủ. SQLite chạy trong trình duyệt bằng sql.js; máy chủ Node.js là lựa chọn thêm. Các trang nằm ở thư mục ngoài cùng, địa chỉ dạng `san-pham.html?sp=<slug>`, ảnh và mẫu 3D trong `assets/`. Chỗ nào bên dưới khác với mục này thì lấy theo `README.md`.
> Phạm vi: phiên bản đầu tiên (v1), chạy thử trên máy cá nhân trước khi đưa lên mạng.

---

## 1. Tổng quan

Website bán đồ thể thao với điểm nhấn là **xem sản phẩm 3D phong cách hoạt hình**: khách xoay 360°, phóng to từng mẫu ngay trên trang. Khách để lại thông tin đặt hàng (sản phẩm, size, số lượng, địa chỉ), chủ shop gọi xác nhận và **tự giao COD**.

### Các quyết định đã chốt

| Hạng mục | Quyết định |
|---|---|
| Cách bán | Giỏ hàng + form đặt hàng, **thanh toán khi nhận hàng (COD)**, chủ shop tự ship |
| Đăng nhập | **Không bắt buộc**: khách vãng lai vẫn đặt được; có tài khoản thì lưu thông tin và xem lịch sử đơn |
| Phí ship | **Miễn phí nội thành TP. Hồ Chí Minh**; nơi khác khách trả **40.000đ/đơn** (sửa được trong trang quản trị) |
| Nhận và đổi hàng | **Được đồng kiểm** trước khi trả tiền. **Đổi trong 3 ngày**, khách chịu phí ship. **Không bảo hành** |
| Công nghệ | **HTML + CSS + JavaScript thuần**, database **SQLite** |
| Giao diện | **Hoạt hình vui tươi**, tông sáng, **nền trắng (light mode)** |
| Tính năng v1 | Trang quản trị · Tài khoản khách hàng · Tìm kiếm + bộ lọc |
| Menu đầu trang | **Trang chủ · Về chúng tôi · Sản phẩm · Chính sách bán hàng** |
| Đầu trang còn có | **Hotline · Ô tìm kiếm sản phẩm theo tên** |
| Chân trang | **Địa chỉ và thông tin liên hệ · Google Maps · Kênh và video YouTube** |
| Giá, size, màu | Mình đề xuất sẵn (mục 3), chủ shop chỉnh lại trong trang quản trị |
| Nơi chạy | Chạy thử trên máy tính này trước, sau đó mới thuê VPS + tên miền |

---

## 2. Công nghệ

Trình duyệt không đọc trực tiếp được SQLite, nên cần một máy chủ nhỏ ở giữa. Máy chủ này cũng viết bằng **JavaScript** (chạy bằng Node.js), vẫn đúng yêu cầu "chỉ HTML, CSS, JavaScript".

| Phần | Dùng gì | Ghi chú |
|---|---|---|
| Giao diện khách | HTML + CSS + JavaScript thuần (ES modules) | Không dùng React/Vue hay framework CSS |
| Trang quản trị | HTML + CSS + JavaScript thuần | Chạy ở đường dẫn `/admin` |
| Máy chủ | Node.js (máy đang có bản 26) với module có sẵn `node:http` | Không cần cài thêm gói npm |
| Database | SQLite qua module có sẵn `node:sqlite` | Một file duy nhất `data/shop.db`, dễ sao lưu |
| Mật khẩu | `node:crypto` (thuật toán scrypt) | Không lưu mật khẩu dạng chữ thường |
| Xem 3D | Thư viện **three.js**, chép vào `public/vendor/` | Là thư viện JavaScript. Dùng lại trình xem hoạt hình (tô bóng toon + viền đen) đã làm ở `scripts/lib-3d.mjs` |
| Font chữ | Baloo 2, lưu cùng website | Chạy được cả khi không có mạng |

**Lý do chọn:** không phụ thuộc thư viện ngoài, dễ hiểu, dễ sửa. SQLite đủ sức cho một shop nhỏ, tới hàng chục nghìn đơn.

---

## 3. Danh mục sản phẩm (35 mẫu)

Toàn bộ mô hình 3D đã có trong 5 thư mục con của `Images/`. Giá dưới đây là **giá đề xuất để chạy thử**, chủ shop sửa lại trong trang quản trị. Bảng này để tra nhanh; nếu lệch với `03-san-pham.md` thì lấy theo `03-san-pham.md`.

### Quy ước size

| Nhóm | Size |
|---|---|
| Giày, dép Nam | 39 – 44 |
| Giày, dép Nữ | 35 – 40 |
| Giày, dép Unisex | 36 – 44 |
| Áo, quần Nam / Unisex | S, M, L, XL, XXL |
| Áo, quần Nữ | XS, S, M, L, XL |
| Balo | Freesize |

**Màu sắc:** v1 mỗi mẫu có **1 màu**, đúng như mô hình 3D. Tên màu ghi trong `03-san-pham.md`. Muốn bán thêm màu khác thì tạo thành một sản phẩm riêng.
**Tồn kho mặc định khi khởi tạo:** 20 cái cho mỗi size.

### 3.1. Giày thể thao (5)

| Mã | Tên sản phẩm | Môn | Đối tượng | Giá đề xuất |
|---|---|---|---|---|
| GI01 | Giày chạy bộ Sprint X Nam | Chạy bộ | Nam | 890.000đ |
| GI02 | Giày chạy bộ Cloud Step Nữ | Chạy bộ | Nữ | 850.000đ |
| GI03 | Giày tập Gym Power Flex Unisex | Gym | Unisex | 790.000đ |
| GI04 | Giày bóng rổ Air Jump Nam | Bóng rổ | Nam | 1.290.000đ |
| GI05 | Giày cầu lông Speed Court Unisex | Cầu lông | Unisex | 750.000đ |

### 3.2. Dép thể thao (5)

| Mã | Tên sản phẩm | Môn | Đối tượng | Giá đề xuất |
|---|---|---|---|---|
| DE01 | Dép quai ngang Slide Max Nam | Hằng ngày | Nam | 290.000đ |
| DE02 | Dép quai ngang Soft Fit Nữ | Hằng ngày | Nữ | 260.000đ |
| DE03 | Dép thể thao Cross Strap Unisex | Dã ngoại | Unisex | 320.000đ |
| DE04 | Dép đúc Foam Walk Unisex | Hằng ngày | Unisex | 220.000đ |
| DE05 | Dép đi biển Ocean Slide Unisex | Đi biển | Unisex | 199.000đ |

### 3.3. Balo thể thao (5)

| Mã | Tên sản phẩm | Môn | Dung tích | Giá đề xuất |
|---|---|---|---|---|
| BA01 | Balo Gym Active 20L | Gym | 20L | 490.000đ |
| BA02 | Balo chạy bộ Run Pack 10L | Chạy bộ | 10L | 450.000đ |
| BA03 | Balo du lịch Sport Travel 30L | Du lịch | 30L | 690.000đ |
| BA04 | Balo đi học Urban Sport 18L | Đi học | 18L | 420.000đ |
| BA05 | Balo thể thao Mini Fit 12L | Gym | 12L | 350.000đ |

### 3.4. Quần thể thao (10)

| Mã | Tên sản phẩm | Môn | Đối tượng | Giá đề xuất |
|---|---|---|---|---|
| QU01 | Quần short chạy bộ Speed Run Nam | Chạy bộ | Nam | 249.000đ |
| QU02 | Quần short Gym Flex Nam | Gym | Nam | 269.000đ |
| QU03 | Quần jogger Active Nam | Hằng ngày | Nam | 399.000đ |
| QU04 | Quần dài Training Pro Nam | Gym | Nam | 429.000đ |
| QU05 | Quần nỉ Sport Comfort Unisex | Hằng ngày | Unisex | 359.000đ |
| QU06 | Quần legging Fit Move Nữ | Gym / Yoga | Nữ | 329.000đ |
| QU07 | Quần short Run Light Nữ | Chạy bộ | Nữ | 229.000đ |
| QU08 | Quần jogger Easy Fit Nữ | Hằng ngày | Nữ | 379.000đ |
| QU09 | Quần ống rộng Sport Style Nữ | Hằng ngày | Nữ | 399.000đ |
| QU10 | Quần short Tennis Ace Nữ | Tennis | Nữ | 349.000đ |

### 3.5. Áo thể thao (10)

| Mã | Tên sản phẩm | Môn | Đối tượng | Giá đề xuất |
|---|---|---|---|---|
| AO01 | Áo thun thể thao Dry Fit Nam | Gym | Nam | 219.000đ |
| AO02 | Áo ba lỗ Gym Power Nam | Gym | Nam | 189.000đ |
| AO03 | Áo polo Sport Court Nam | Tennis | Nam | 329.000đ |
| AO04 | Áo khoác gió Wind Run Nam | Chạy bộ | Nam | 549.000đ |
| AO05 | Áo thun chạy bộ Air Light Nữ | Chạy bộ | Nữ | 209.000đ |
| AO06 | Áo ba lỗ Active Tank Nữ | Gym | Nữ | 179.000đ |
| AO07 | Áo bra thể thao Flex Support Nữ | Gym / Yoga | Nữ | 259.000đ |
| AO08 | Áo polo Tennis Style Nữ | Tennis | Nữ | 309.000đ |
| AO09 | Áo dài tay Running Pro Unisex | Chạy bộ | Unisex | 289.000đ |
| AO10 | Áo hoodie Sport Street Unisex | Hằng ngày | Unisex | 499.000đ |

### Bộ lọc sẽ có

- **Danh mục:** Giày, Dép, Balo, Quần, Áo.
- **Đối tượng:** Nam, Nữ, Unisex. Chọn Nam hoặc Nữ thì hiện cả hàng Unisex. Balo tính là Unisex.
- **Môn thể thao:** Chạy bộ, Gym, Bóng rổ, Cầu lông, Tennis, Yoga, Dã ngoại, Đi biển, Du lịch, Đi học, Hằng ngày. Một sản phẩm có thể thuộc nhiều môn (ví dụ Gym và Yoga).
- **Khoảng giá:** dưới 300k, 300k – 600k, trên 600k.
- **Size:** chỉ hiện các size đang còn hàng.
- **Sắp xếp:** mới nhất, giá tăng dần, giá giảm dần, bán chạy.

---

## 4. Cấu trúc thư mục

```
WEB_BAN_DO_THE_THAO/
├── File Spec/                  ← tài liệu
│   ├── Plan.md                 ← file này
│   └── 01-trang-chu.md, 02-ve-chung-toi.md, 03-san-pham.md, 04-chinh-sach-ban-hang.md  ← nội dung các trang
├── Images/                     ← file gốc (giữ nguyên)
│   ├── Giày thể thao/, Dép thể thao/, Balo thể thao/, Quần thể thao/, Áo thể thao/  ← file 3D .glb
│   └── Logo Cong Ty/           ← binh-sport-logo-white.png
├── server/                     ← máy chủ Node.js (JavaScript)
│   ├── server.js               ← khởi động, định tuyến, phục vụ file tĩnh
│   ├── db.js                   ← mở SQLite, chạy schema
│   ├── schema.sql              ← cấu trúc bảng
│   ├── seed.js                 ← nạp 35 sản phẩm, size, giá, tài khoản admin
│   ├── auth.js                 ← mật khẩu, phiên đăng nhập
│   └── api/                    ← products.js, orders.js, customers.js, admin.js
├── public/                     ← mọi thứ trình duyệt tải về
│   ├── index.html              ← trang chủ
│   ├── ve-chung-toi.html       ← về chúng tôi
│   ├── chinh-sach.html         ← chính sách bán hàng
│   ├── danh-muc.html           ← danh sách + bộ lọc + tìm kiếm
│   ├── san-pham.html           ← chi tiết sản phẩm + xem 3D
│   ├── gio-hang.html
│   ├── dat-hang.html           ← form đặt hàng COD
│   ├── dat-hang-thanh-cong.html
│   ├── tra-cuu-don.html        ← tra cứu đơn bằng mã đơn + SĐT
│   ├── tai-khoan.html          ← đăng ký / đăng nhập / hồ sơ / lịch sử đơn
│   ├── css/                    ← theme.css, components.css
│   ├── js/                     ← layout.js (đầu trang + chân trang), api.js, cart.js, viewer3d.js, filters.js, ...
│   ├── vendor/three/           ← thư viện three.js
│   ├── fonts/                  ← Baloo 2
│   ├── models/                 ← file .glb (tên không dấu, xem mục 7)
│   └── images/thumbs/          ← ảnh đại diện PNG của từng sản phẩm
├── admin/                      ← trang quản trị (/admin)
│   ├── index.html              ← khung chung cho mọi mục quản trị
│   ├── css/admin.css
│   └── js/                     ← dashboard.js, orders.js, products.js, customers.js, pages.js, settings.js
├── data/shop.db                ← database (không đưa lên git)
└── scripts/                    ← script tạo mô hình 3D
```

### Nội dung lấy từ file nào

| File | Trang trên web | Địa chỉ trang | Lưu trong database |
|---|---|---|---|
| `01-trang-chu.md` | `index.html`, đầu trang, chân trang | `/` | `settings` |
| `02-ve-chung-toi.md` | `ve-chung-toi.html` | `/ve-chung-toi` | `pages` |
| `03-san-pham.md` | `danh-muc.html` (danh sách) | `/san-pham` | `products`, `product_sports`, `variants` |
| `03-san-pham.md` | `san-pham.html` (chi tiết) | `/san-pham/<slug>` | như trên |
| `04-chinh-sach-ban-hang.md` | `chinh-sach.html` | `/chinh-sach` | `pages`, mỗi mục một dòng |

- `seed.js` đọc các file này **một lần** khi tạo database. Sau đó mọi thay đổi làm trong trang quản trị; chạy lại `seed.js` không được ghi đè dữ liệu đang có.
- Chỗ nào còn `[ĐIỀN: …]` thì `seed.js` liệt kê ra và web ẩn dòng đó, không để khách nhìn thấy.
- Máy chủ chèn sẵn tiêu đề, mô tả và ảnh của sản phẩm vào HTML của `/san-pham/<slug>`, để Google và Zalo/Facebook hiện đúng khi chia sẻ link.

---

## 5. Database (SQLite)

```sql
-- Danh mục: Giày, Dép, Balo, Quần, Áo
CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,          -- giay, dep, balo, quan, ao
  name TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER DEFAULT 0
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,          -- GI01, AO10…
  slug TEXT UNIQUE NOT NULL,          -- giay-chay-bo-sprint-x-nam
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  gender TEXT CHECK (gender IN ('nam','nu','unisex')),
  description TEXT,                   -- mô tả ngắn
  material TEXT,                      -- chất liệu
  highlights TEXT,                    -- đặc điểm nổi bật
  capacity TEXT,                      -- dung tích, chỉ dùng cho balo
  search_text TEXT NOT NULL,          -- tên + mã, bỏ dấu, chữ thường, đ → d (dùng cho tìm kiếm)
  price INTEGER NOT NULL,             -- đơn vị: đồng
  sale_price INTEGER,                 -- giá khuyến mãi (để trống nếu không có)
  model_path TEXT,                    -- /models/giay-chay-bo-sprint-x-nam.glb
  thumb_path TEXT,                    -- /images/thumbs/….png
  color_name TEXT,
  is_active INTEGER DEFAULT 1,        -- ẩn/hiện trên web
  is_featured INTEGER DEFAULT 0,      -- hiện ở trang chủ
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Một sản phẩm có thể thuộc nhiều môn
CREATE TABLE product_sports (
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sport TEXT NOT NULL,                -- chay-bo, gym, yoga, bong-ro…
  PRIMARY KEY (product_id, sport)
);

-- Mỗi size là một biến thể có tồn kho riêng
CREATE TABLE variants (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  size TEXT NOT NULL,                 -- 39, M, Freesize…
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  is_active INTEGER DEFAULT 1,        -- bỏ size đã từng bán thì ẩn đi, không xóa
  UNIQUE (product_id, size)
);

CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL,         -- đăng nhập bằng SĐT
  email TEXT,
  password_hash TEXT NOT NULL,
  address TEXT, ward TEXT, province TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE admins (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE sessions (
  token TEXT PRIMARY KEY,             -- chuỗi ngẫu nhiên, lưu trong cookie httpOnly
  customer_id INTEGER REFERENCES customers(id),
  admin_id INTEGER REFERENCES admins(id),
  csrf_token TEXT NOT NULL,           -- gửi kèm mọi yêu cầu thay đổi dữ liệu
  expires_at TEXT NOT NULL
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,          -- ví dụ BS2612200001
  customer_id INTEGER REFERENCES customers(id),   -- trống nếu khách vãng lai
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL, ward TEXT NOT NULL, province TEXT NOT NULL,
  note TEXT,
  subtotal INTEGER NOT NULL,
  shipping_fee INTEGER NOT NULL,      -- lưu lại phí tại thời điểm đặt (0 hoặc 40.000)
  total INTEGER NOT NULL,
  payment_method TEXT DEFAULT 'COD',
  status TEXT NOT NULL DEFAULT 'moi'
    CHECK (status IN ('moi','da-xac-nhan','dang-giao','da-giao','da-huy')),  -- xem mục 6.4
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  variant_id INTEGER REFERENCES variants(id),
  product_name TEXT NOT NULL,         -- chụp lại tên, size, giá lúc đặt
  size TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE order_history (          -- ai đổi trạng thái, lúc nào
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  status TEXT NOT NULL,
  note TEXT,
  admin_id INTEGER REFERENCES admins(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Cấu hình chung. Các khóa dự kiến:
--   shop_name, hotline, zalo, facebook, email, address, opening_hours,
--   shipping_fee (40000, phí ngoài nội thành), free_ship_province (Thành phố Hồ Chí Minh),
--   free_ship_wards (danh sách phường nội thành được miễn phí), announcement (dải thông báo đầu trang),
--   map_embed_url (link nhúng Google Maps), youtube_video_id (mã video YouTube),
--   youtube_channel_url (link kênh YouTube),
--   size_guide_shoes, size_guide_men, size_guide_women (bảng chọn size)
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Nội dung trang tĩnh do admin soạn: Về chúng tôi và các mục Chính sách bán hàng
CREATE TABLE pages (
  slug TEXT PRIMARY KEY,              -- ve-chung-toi, cs-dat-hang, cs-thanh-toan, cs-van-chuyen, cs-kiem-hang,
                                      -- cs-doi-hang, cs-bao-mat, cs-ho-tro
  group_name TEXT NOT NULL,           -- gioi-thieu hoặc chinh-sach
  title TEXT NOT NULL,
  content TEXT NOT NULL,              -- văn bản có định dạng đơn giản (đoạn, danh sách, in đậm)
  sort_order INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

---

## 6. Chức năng chi tiết

### 6.1. Đầu trang và chân trang (dùng chung cho mọi trang khách hàng)

Đầu trang và chân trang viết **một lần** trong `public/js/layout.js` rồi chèn vào mọi trang, để sửa một chỗ là cả web đổi theo.

#### Đầu trang (header)

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ [Logo]    [🔍 Tìm tên sản phẩm…              ]    📞 Hotline    [👤]   [🛒 2]  │
├──────────────────────────────────────────────────────────────────────────────┤
│      Trang chủ     Về chúng tôi     Sản phẩm ▾     Chính sách bán hàng       │
└──────────────────────────────────────────────────────────────────────────────┘
```

| Mục menu | Dẫn tới | Ghi chú |
|---|---|---|
| **Trang chủ** | `index.html` | Bấm logo cũng về trang chủ |
| **Về chúng tôi** | `ve-chung-toi.html` | Giới thiệu shop (mục 6.2) |
| **Sản phẩm** ▾ | `danh-muc.html` | Rê chuột (máy tính) hoặc chạm (điện thoại) mở menu con: **Giày · Dép · Balo · Quần · Áo**, kèm lối tắt **Nam · Nữ · Unisex** |
| **Chính sách bán hàng** | `chinh-sach.html` | Gộp các chính sách trên một trang, có mục lục nhảy nhanh (mục 6.2) |

- **Hotline:** luôn hiện ở đầu trang, bấm vào là gọi (liên kết `tel:`). Số lấy từ khóa `hotline` trong bảng `settings`, dùng chung với chân trang.
- **Ô tìm kiếm theo tên:** gõ từ 2 ký tự thì hiện tối đa 6 gợi ý (ảnh, tên, giá), bấm gợi ý để vào thẳng sản phẩm. Nhấn Enter thì mở `danh-muc.html?q=…` với toàn bộ kết quả. Không phân biệt dấu và chữ hoa.
- **Bên phải:** biểu tượng tài khoản (đã đăng nhập thì hiện tên), giỏ hàng có số lượng món.
- **Mục đang xem** được tô màu nhấn và gạch chân đậm.
- **Header dính trên cùng** khi cuộn trang, thu gọn chiều cao lại cho đỡ chiếm chỗ.
- **Trên điện thoại:** menu gom vào nút ☰ mở ngăn kéo từ bên trái. Logo, nút gọi 📞 và giỏ hàng vẫn luôn hiện. Ô tìm kiếm nằm thành một hàng riêng bên dưới.
- **Dải thông báo mỏng** phía trên header (bật/tắt trong admin), ví dụ: "🚚 Nhận hàng mới trả tiền, miễn phí giao hàng nội thành TP. Hồ Chí Minh".

#### Chân trang (footer)

```
┌───────────────────────────┬──────────────────────────┬──────────────────────────────┐
│ THÔNG TIN LIÊN HỆ          │ BẢN ĐỒ CỬA HÀNG           │ VIDEO GIỚI THIỆU             │
│ 🏪 Tên shop                │ ┌──────────────────────┐ │ ┌──────────────────────────┐ │
│ 📍 Địa chỉ                 │ │   Google Maps        │ │ │   ▶ YouTube              │ │
│ 📞 Hotline (bấm để gọi)    │ │   (nhúng iframe)     │ │ │   (nhúng iframe)         │ │
│ 💬 Zalo · Facebook         │ └──────────────────────┘ │ └──────────────────────────┘ │
│ ✉️ Email                   │ [Chỉ đường]              │                              │
│ 🕘 Giờ hỗ trợ              │                          │ [Xem kênh YouTube]           │
├───────────────────────────┴──────────────────────────┴──────────────────────────────┤
│ Liên kết nhanh: Trang chủ · Về chúng tôi · Sản phẩm · Chính sách bán hàng · Tra cứu đơn │
│ © 2026 Bình Sport – Năng động mỗi ngày                                               │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

| Khối | Nội dung | Cách làm |
|---|---|---|
| **Thông tin liên hệ** | Tên shop, địa chỉ, hotline, Zalo, Facebook, email, giờ hỗ trợ | Hotline dùng liên kết `tel:` để bấm gọi trên điện thoại. Zalo mở `https://zalo.me/<số>`. Tất cả lấy từ bảng `settings` |
| **Google Maps** | Bản đồ vị trí cửa hàng + nút "Chỉ đường" | Nhúng `<iframe>` từ Google Maps (Chia sẻ → Nhúng bản đồ). Admin chỉ cần dán link nhúng. Không cần khóa API |
| **Video YouTube** | Video giới thiệu shop hoặc sản phẩm | Nhúng `<iframe>` dạng `https://www.youtube-nocookie.com/embed/<mã video>`. Admin dán link YouTube bình thường, máy chủ tự lấy mã video |
| **Kênh YouTube** | Nút "Xem kênh YouTube" dưới video | Mở link kênh ở thẻ mới. Vẫn hiện nút khi chưa có video |
| **Liên kết nhanh + bản quyền** | 4 mục menu + Tra cứu đơn, dòng © | Lặp lại menu để khách ở cuối trang không phải cuộn ngược lên |

- **Tải chậm cho nhanh:** bản đồ và video có thuộc tính `loading="lazy"`. Video chỉ hiện ảnh bìa + nút ▶, khách bấm mới tải trình phát YouTube.
- **Tỉ lệ khung:** bản đồ và video giữ tỉ lệ 16:9, co giãn theo chiều rộng.
- **Trên điện thoại:** 3 khối xếp dọc theo thứ tự Liên hệ → Bản đồ → Video.
- **Để trống thì ẩn:** chưa nhập link bản đồ, video hoặc kênh YouTube thì phần đó tự ẩn, không để khung trống.

### 6.2. Phía khách hàng

| Trang | Nội dung |
|---|---|
| **Về chúng tôi** | Câu chuyện thương hiệu, sứ mệnh "đồ thể thao vui nhộn, xem 3D trước khi mua". 3 điểm mạnh: xem 3D 360°, thanh toán khi nhận hàng, miễn phí giao hàng nội thành. Ảnh hoặc mẫu 3D minh họa. Nội dung sửa trong admin. |
| **Chính sách bán hàng** | Một trang, có mục lục ở đầu: **Đặt hàng** · **Thanh toán COD** · **Vận chuyển** (miễn phí nội thành TP. Hồ Chí Minh, nơi khác 40.000đ) · **Đồng kiểm khi nhận hàng** · **Đổi hàng** trong 3 ngày · **Thông tin khách hàng** · **Hỗ trợ và khiếu nại**. Mỗi mục sửa trong admin. |
| **Trang chủ** | Banner lớn có 1 mẫu 3D xoay. 5 ô danh mục. Sản phẩm nổi bật. Mục "Theo môn thể thao". Khối cam kết ngay dưới banner: COD, miễn phí giao nội thành, đồng kiểm, đổi hàng trong 3 ngày, xem 3D, không cần tài khoản. |
| **Danh mục / Tìm kiếm** | Lưới sản phẩm dùng ảnh đại diện PNG để tải nhanh. Bộ lọc bên trái (điện thoại: nút "Lọc" mở ngăn kéo). Ô tìm kiếm không phân biệt dấu ("giay chay bo" vẫn tìm ra "Giày chạy bộ"). SQLite không tự làm được việc này, nên máy chủ bỏ dấu từ khóa rồi so với cột `search_text`. Phân trang. |
| **Chi tiết sản phẩm** | Khung xem 3D: xoay, phóng to, nút dừng xoay. Tên, giá, mô tả. Chọn size, size hết hàng bị làm mờ. Chọn số lượng. Nút "Thêm vào giỏ" và "Mua ngay". Bảng hướng dẫn chọn size. Gợi ý sản phẩm cùng môn. |
| **Giỏ hàng** | Lưu trong trình duyệt (localStorage), không cần đăng nhập. Sửa số lượng, đổi size, xóa. Hiện tạm tính và ghi chú "Miễn phí giao nội thành TP. Hồ Chí Minh, nơi khác 40.000đ", vì lúc này chưa biết địa chỉ. |
| **Đặt hàng** | Form: họ tên, số điện thoại, tỉnh/thành, phường/xã, địa chỉ cụ thể, ghi chú (không còn cấp quận/huyện từ 1/7/2025). Chọn xong phường/xã thì hiện ngay phí ship và tổng tiền. Có link tới chính sách thông tin khách hàng. Khách đã đăng nhập thì tự điền sẵn. Phương thức: **COD**. Máy chủ kiểm tra lại giá và tồn kho trước khi tạo đơn. |
| **Đặt hàng thành công** | Mã đơn, tóm tắt đơn, lời nhắn "Shop sẽ gọi xác nhận trong 24 giờ". |
| **Tra cứu đơn** | Nhập mã đơn + số điện thoại để xem trạng thái (dành cho khách vãng lai). |
| **Tài khoản** | Đăng ký bằng SĐT + mật khẩu. Đăng nhập, đăng xuất. Sửa hồ sơ và địa chỉ mặc định. Lịch sử đơn và trạng thái. Đơn còn ở trạng thái "Mới" thì khách tự hủy được. Quên mật khẩu: khách gọi hotline, admin xác minh rồi đặt mật khẩu tạm. |

### 6.3. Trang quản trị (`/admin`)

| Trang | Nội dung |
|---|---|
| **Đăng nhập** | Tài khoản admin tạo bằng lệnh khi cài đặt, không có trang đăng ký công khai. |
| **Tổng quan** | Số đơn mới cần gọi, doanh thu hôm nay / tháng này (tính trên đơn đã giao), sản phẩm sắp hết hàng (dưới 3 cái). |
| **Sản phẩm** | Danh sách và tìm kiếm. Thêm, sửa, ẩn sản phẩm: tên, mô tả, danh mục, đối tượng, môn, giá, giá khuyến mãi, nổi bật. Sửa size và tồn kho từng size. Tải lên file `.glb` và ảnh đại diện. Xem trước 3D ngay trong trang. |
| **Đơn hàng** | Lọc theo trạng thái và ngày, tìm theo mã đơn hoặc SĐT. Xem chi tiết, bấm số điện thoại để gọi. Đổi trạng thái kèm ghi chú. In phiếu giao hàng (khổ A5: tên, SĐT, địa chỉ, sản phẩm, tiền thu hộ). |
| **Khách hàng** | Danh sách, số đơn, tổng chi tiêu, xem đơn của từng khách. Đặt lại mật khẩu cho khách. |
| **Nội dung trang** | Soạn trang **Về chúng tôi** và từng mục **Chính sách bán hàng** bằng ô soạn thảo đơn giản (in đậm, danh sách, xuống dòng). Có nút xem trước. |
| **Cài đặt** | Phí ship ngoài nội thành (mặc định 40.000đ) và danh sách phường nội thành được miễn phí. Dải thông báo đầu trang. **Thông tin liên hệ chân trang:** tên shop, địa chỉ, hotline, Zalo, Facebook, email, giờ hỗ trợ. **Bảng chọn size.** **Link nhúng Google Maps** (có ô xem trước bản đồ). **Link video YouTube** (dán link thường, tự lấy mã video, có ô xem trước). **Link kênh YouTube.** |

### 6.4. Luồng đơn hàng COD

```
Mới ──(shop gọi xác nhận)──► Đã xác nhận ──► Đang giao ──► Đã giao (đã thu tiền)
  │                              │               │
  └──────────────► Đã hủy ◄──────┴───────────────┘   (khách hủy / không nghe máy / hoàn hàng)
```

- **Trừ tồn kho** ngay khi khách đặt, để hai khách không cùng mua món cuối cùng. **Hoàn lại tồn kho** khi đơn bị hủy.
- **Phí ship:** miễn phí khi tỉnh/thành là Thành phố Hồ Chí Minh **và** phường nằm trong `free_ship_wards`; còn lại tính `shipping_fee`. Máy chủ tự tính, không nhận số tiền từ trình duyệt.
- **Các bước được phép:** `moi` → `da-xac-nhan` → `dang-giao` → `da-giao`. Ba trạng thái đầu có thể chuyển sang `da-huy`. `da-giao` và `da-huy` là trạng thái cuối, không đổi nữa.
- **Tạo đơn trong một giao dịch database:** chỉ trừ kho khi còn đủ hàng. Nếu thiếu, không tạo đơn và trả lỗi 409 kèm danh sách món thiếu và số còn lại, để giỏ hàng báo khách sửa.
- **Hoàn kho đúng một lần** khi đơn chuyển sang `da-huy`.
- **Giờ Việt Nam:** database lưu giờ UTC, nên doanh thu theo ngày và mã đơn phải đổi sang UTC+7. Doanh thu tính theo ngày chuyển sang `da-giao`.
- Mỗi lần đổi trạng thái đều ghi vào `order_history`.
- **Mã đơn:** `BS` + ngày (YYMMDD) + số thứ tự 4 chữ số, ví dụ `BS2612200001`.

---

## 7. Hiển thị 3D trên web

- **Trình xem:** dùng lại trình xem hoạt hình đã làm (tô bóng 3 bậc, viền đen, bóng đổ mềm, tự căn khung). Tách thành `public/js/viewer3d.js`.
- **Tên file:** các file `.glb` gốc trong `Images/` có tên tiếng Việt có dấu và khoảng trắng. Khi nạp dữ liệu, script `seed.js` **chép sang `public/models/` với tên không dấu**, ví dụ `WBDTT_Giày chạy bộ Sprint X Nam.glb` → `giay-chay-bo-sprint-x-nam.glb`. Thư mục `Images/` giữ nguyên.
- **Ảnh đại diện:** trang danh sách **không** mở 35 khung 3D cùng lúc (rất nặng). Dùng ảnh PNG chụp sẵn từ mô hình, tạo bằng trang công cụ "Tạo ảnh đại diện": mở từng mẫu 3D, chụp khung hình và lưu PNG theo tên `<slug>.png`. Công cụ làm ở **giai đoạn 1**, chỉ mở được trên máy chạy web, sau đó đưa vào admin ở giai đoạn 6. Chỉ trang chi tiết mới tải 3D.
- **Tải chậm:** chỉ tải file 3D khi khung xem hiện trên màn hình. Trong lúc chờ thì hiện ảnh đại diện.
- **Dự phòng:** máy không hỗ trợ WebGL thì hiện ảnh đại diện thay cho 3D.

---

## 8. Thiết kế giao diện

Màu lấy từ **logo Bình Sport** (cam và xanh đen), kết hợp phong cách hoạt hình của các mẫu 3D, **nền trắng, tông sáng**.

| Thành phần | Quy ước |
|---|---|
| Nền | Trắng `#FFFFFF`; khối phụ kem nhạt `#FFF8EF` |
| **Màu chính (cam logo)** | `#F45124`: nút mua hàng, mục menu đang xem, số lượng trên giỏ hàng. Chữ đặt trên nền cam dùng xanh đen, không dùng chữ trắng nhỏ (khó đọc) |
| Cam đậm | `#C93A12`: dùng khi cần chữ màu cam trên nền trắng (liên kết, giá) |
| Chữ và viền (xanh đen logo) | `#19252D`; viền 3px, bo góc 16–24px |
| Bóng đổ | Bóng "dán" lệch: `5px 6px 0 #19252D` (không mờ) |
| Màu phụ theo danh mục | Giày `#2F6BFF` · Dép `#FF7F9F` · Balo `#6A9C12` · Quần `#7B5CFF` · Áo `#14B8A6`. Chỉ dùng cho nhãn và nền thẻ, không dùng cho nút |
| Giá / khuyến mãi | Giá: cam đậm `#C93A12`. Nhãn giảm giá: nền cam `#F45124`, chữ xanh đen |
| Logo | Đặt trên nền trắng, vì file logo hiện có nền trắng liền, không trong suốt |
| Font | **Baloo 2** (tiêu đề 700–800, nội dung 500) |
| Nút | Nút chính: nền cam `#F45124`, chữ và viền xanh đen. Nút phụ: nền trắng, viền xanh đen. Cả hai khi bấm "lún" xuống 2–3px |
| Thẻ sản phẩm | Nền gradient nhạt theo màu sản phẩm, ảnh 3D, nhãn môn thể thao, giá to rõ |
| Hiệu ứng | Nhẹ nhàng: thẻ hơi nghiêng khi rê chuột, sản phẩm 3D nhún lên xuống |

**Hỗ trợ điện thoại:** thiết kế ưu tiên màn hình nhỏ (từ 360px). Trên điện thoại, thanh dưới cùng có 3 nút: Danh mục, Giỏ hàng, Tài khoản.
**Dễ dùng cho mọi người:** độ tương phản chữ đạt chuẩn, dùng được bằng bàn phím, ảnh có mô tả thay thế.

---

## 9. Danh sách API

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/api/categories` | Danh mục |
| GET | `/api/products?q=&category=&gender=&sport=&min=&max=&size=&featured=&sort=&page=` | Danh sách + lọc + tìm kiếm |
| GET | `/api/products/:slug` | Chi tiết + size + tồn kho |
| POST | `/api/orders` | Tạo đơn COD (khách vãng lai hoặc đã đăng nhập). Gửi: `full_name`, `phone`, `province`, `ward`, `address`, `note`, `items: [{variant_id, quantity}]`. Trả về: mã đơn, tổng tiền. Lỗi: 400 dữ liệu sai, 409 hết hàng |
| POST | `/api/cart/quote` | Tính lại giá, tồn kho và phí ship cho giỏ hàng |
| GET | `/api/orders/lookup?code=&phone=` | Tra cứu đơn |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Tài khoản khách |
| GET/PUT | `/api/me` | Hồ sơ khách |
| PUT | `/api/me/password` | Đổi mật khẩu |
| GET | `/api/me/orders` | Lịch sử đơn |
| POST | `/api/me/orders/:code/cancel` | Khách hủy đơn đang "Mới" |
| GET | `/api/settings/public` | Phí ship, phường được miễn phí, dải thông báo, thông tin liên hệ, link bản đồ, mã video và link kênh YouTube (dùng cho đầu trang và chân trang) |
| GET | `/api/pages/:slug` | Nội dung trang Về chúng tôi / từng mục Chính sách |
| GET | `/api/pages?group=chinh-sach` | Toàn bộ mục chính sách theo thứ tự (trang Chính sách bán hàng) |

**API quản trị** (đều bắt buộc đăng nhập admin, đường dẫn bắt đầu bằng `/api/admin`):

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| POST | `/login`, `/logout` | Đăng nhập, đăng xuất |
| GET | `/dashboard` | Số liệu trang Tổng quan |
| GET/POST | `/products` | Danh sách, thêm sản phẩm |
| GET/PUT | `/products/:id` | Xem, sửa, ẩn/hiện sản phẩm |
| PUT | `/products/:id/variants` | Size, tồn kho, ẩn/hiện size |
| PUT | `/products/:id/model`, `/products/:id/thumb` | Tải lên một file, gửi thẳng nội dung file (không dùng form nhiều phần, nên không cần thư viện). `.glb` tối đa 5 MB, `.png` tối đa 1 MB. Máy chủ kiểm tra đúng loại file và tự đặt tên theo slug |
| GET | `/orders?status=&from=&to=&q=&page=` | Danh sách đơn |
| GET | `/orders/:code` | Chi tiết đơn (dùng cả cho phiếu giao hàng) |
| POST | `/orders/:code/status` | Đổi trạng thái kèm ghi chú |
| GET | `/customers`, `/customers/:id` | Khách hàng và đơn của khách |
| POST | `/customers/:id/reset-password` | Đặt mật khẩu tạm |
| GET/PUT | `/pages`, `/pages/:slug` | Nội dung trang |
| GET/PUT | `/settings` | Cài đặt |
| PUT | `/password` | Đổi mật khẩu quản trị |

---

## 10. Bảo mật và an toàn dữ liệu

- **Mật khẩu:** mã hóa bằng scrypt (có "muối"), không bao giờ lưu dạng chữ thường.
- **Phiên đăng nhập:** cookie `httpOnly` + `SameSite=Lax`, hết hạn sau 30 ngày (admin: 12 giờ).
- **Database:** mọi câu SQL dùng tham số, chống chèn mã SQL.
- **Kiểm tra dữ liệu:** máy chủ kiểm tra mọi dữ liệu gửi lên (SĐT Việt Nam 10 số, số lượng 1–20, size có thật, giá lấy từ database, không tin giá do trình duyệt gửi).
- **Chống spam và dò thông tin:** giới hạn số lần đặt đơn, **tra cứu đơn** và **đăng nhập** theo số điện thoại / địa chỉ IP trong 10 phút.
- **Trang admin:** tách riêng đường dẫn, bắt buộc đăng nhập, chống giả mạo yêu cầu (CSRF token).
- **Hiển thị:** mã hóa ký tự đặc biệt trước khi đưa nội dung khách nhập lên trang, chống chèn mã độc (XSS).
- **Sao lưu:** chép file `data/shop.db` mỗi ngày bằng script `server/backup.js` (lưu vào `data/backup/` kèm ngày giờ).
- **Nhúng bản đồ và video:** Google cho cả đoạn mã `<iframe>`, máy chủ tự tách lấy link. Chỉ chấp nhận link bản đồ bắt đầu bằng `https://www.google.com/maps/embed`. Video chỉ lưu **mã video** (11 ký tự chữ, số, `-`, `_`), không lưu nguyên đoạn mã nhúng. Chính sách bảo mật nội dung (Content-Security-Policy) chỉ cho phép khung nhúng từ `www.google.com` và `www.youtube-nocookie.com`.
- **Nội dung trang do admin soạn:** chỉ giữ các định dạng an toàn (đoạn, in đậm, nghiêng, danh sách, liên kết `https`), loại bỏ mọi thẻ `<script>` và thuộc tính sự kiện.
- **Thông tin khách:** chỉ admin xem được SĐT và địa chỉ; trang tra cứu đơn che bớt SĐT và địa chỉ.

---

## 11. Lộ trình thực hiện

| Giai đoạn | Việc làm | Kết quả để kiểm tra |
|---|---|---|
| **1. Nền móng** | Máy chủ Node, SQLite, schema, seed 35 sản phẩm + size + giá, chép file 3D, công cụ tạo ảnh đại diện | Chạy `node server/server.js`, mở `http://localhost:3000/api/products` thấy đủ 35 sản phẩm. Có đủ 35 ảnh trong `public/images/thumbs/`. Tìm "giay" ra các mẫu giày |
| **2. Giao diện chung** | Theme CSS. **Đầu trang:** menu Trang chủ · Về chúng tôi · Sản phẩm (menu con) · Chính sách bán hàng, hotline, tìm kiếm theo tên, giỏ hàng. **Chân trang:** địa chỉ và liên hệ, Google Maps, kênh và video YouTube. Thanh dưới trên điện thoại. Trình xem 3D | Trang chủ hiện đúng phong cách, mẫu 3D xoay được. 4 mục menu bấm được. Chân trang hiện bản đồ và video (dùng link mẫu) |
| **2b. Trang nội dung** | Trang Về chúng tôi, trang Chính sách bán hàng (có mục lục), nội dung mẫu nạp sẵn | Mở được 2 trang từ menu. Bấm mục lục thì nhảy đúng mục |
| **3. Mua sắm** | Danh mục, bộ lọc, tìm kiếm, chi tiết sản phẩm, giỏ hàng | Lọc "Nữ + Chạy bộ" ra đúng 5 sản phẩm (GI02, BA02, QU07, AO05, AO09, vì tính cả Unisex); thêm 2 size khác nhau vào giỏ |
| **4. Đặt hàng COD** | Form đặt hàng, tạo đơn, trừ kho, trang thành công, tra cứu đơn | Đặt đơn không cần đăng nhập, Phường Chợ Quán (TP. Hồ Chí Minh) được miễn phí ship, đơn đi Hà Nội cộng 40.000đ, tồn kho giảm đúng |
| **5. Tài khoản khách** | Đăng ký, đăng nhập, hồ sơ, lịch sử đơn, hủy đơn | Đăng nhập rồi đặt hàng thì thông tin tự điền; đơn hiện trong lịch sử |
| **6. Trang quản trị** | Đăng nhập admin, tổng quan, sản phẩm, đơn hàng, khách hàng, nội dung trang, cài đặt (liên hệ, bản đồ, video), in phiếu | Đổi trạng thái đơn Mới → Đã giao; hủy đơn thì tồn kho được hoàn. Đổi hotline, link bản đồ, link video trong Cài đặt thì đầu trang và chân trang đổi theo |
| **7. Hoàn thiện** | Kiểm thử, tối ưu tốc độ, giao diện điện thoại, sao lưu, hướng dẫn sử dụng | Chạy ổn trên Chrome, Edge và điện thoại; có file hướng dẫn cho chủ shop |
| **8. Đưa lên mạng (sau)** | Thuê VPS Linux, cài Node, HTTPS, tên miền, sao lưu tự động. Chỉ cần đường link để nộp bài thì có thể dừng ở bản chạy thử | Truy cập bằng tên miền có ổ khóa HTTPS |

---

## 12. Kiểm thử

- **Tự động** (`node --test`): API sản phẩm, bộ lọc, tạo đơn, tính tiền, trừ và hoàn kho, đăng nhập, phân quyền admin.
- **Thủ công:** danh sách kiểm tra cho từng trang (máy tính + điện thoại), đặt thử đơn từ đầu đến cuối, in phiếu giao hàng.
- **Trình duyệt:** Chrome, Edge, Safari trên iPhone, Chrome trên Android.

---

## 13. Việc còn cần chủ shop quyết định

**Đã chốt:** tên và logo Bình Sport, hotline 0393 999 789, địa chỉ 21-23 Nguyễn Biểu, chính sách giao hàng, đồng kiểm, đổi hàng, không bảo hành, nội dung 35 sản phẩm.

**Còn lại, chưa có thì phần đó tạm ẩn:**

1. **Zalo, Facebook, email, giờ hỗ trợ** cho chân trang.
2. **Link kênh YouTube** và **video giới thiệu**.
3. **Ảnh banner trang chủ và ảnh trang Về chúng tôi**, để vào `public/images/`.
4. **Thời gian giao hàng dự kiến** và **thời hạn trả lời khiếu nại** trong `04-chinh-sach-ban-hang.md`.
5. **Danh sách phường nội thành** được miễn phí ship: giai đoạn 1 nạp sẵn danh sách đề xuất, sửa được trong trang quản trị.
6. **Mẫu 3D áo bra Flex Support Nữ:** giữ nguyên hay làm lại kiểu khác.

**Nếu sau này bán hàng thật:** thay nội dung mẫu trong `03-san-pham.md` bằng thông số thật, bổ sung thông tin người bán và hỏi Sở Công Thương về thủ tục thông báo website.
