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

CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_variants_product ON variants(product_id);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_history_order ON order_history(order_id);
