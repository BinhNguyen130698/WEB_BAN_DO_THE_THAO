// Hàm dùng chung: bỏ dấu, tạo slug, kiểm tra dữ liệu, lỗi HTTP
export class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

/** "Giày chạy bộ" -> "giay chay bo" */
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export const slugify = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const searchText = (name, code) => fold(`${name} ${code}`).replace(/\s+/g, ' ').trim();

export const cleanPhone = (s) => String(s ?? '').replace(/[\s.\-]/g, '').replace(/^\+84/, '0');

export function requirePhone(s) {
  const p = cleanPhone(s);
  if (!/^0\d{9}$/.test(p)) throw new HttpError(400, 'Số điện thoại phải gồm 10 số và bắt đầu bằng 0.', { field: 'phone' });
  return p;
}

export function text(value, { field, label, min = 0, max = 200 }) {
  if (value != null && typeof value !== 'string') throw new HttpError(400, `${label} không hợp lệ.`, { field });
  const s = (value ?? '').trim();
  if (s.length < min) throw new HttpError(400, s ? `${label} cần ít nhất ${min} ký tự.` : `Vui lòng nhập ${label.toLowerCase()}.`, { field });
  if (s.length > max) throw new HttpError(400, `${label} dài tối đa ${max} ký tự.`, { field });
  return s;
}

export function integer(value, { field, label, min = 0, max = 1e9 }) {
  const n = typeof value === 'number' ? value : (typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN);
  if (!Number.isInteger(n) || n < min || n > max) throw new HttpError(400, `${label} phải là số nguyên từ ${min} đến ${max}.`, { field });
  return n;
}

export const SPORTS = {
  'chay-bo': 'Chạy bộ', gym: 'Gym', yoga: 'Yoga', 'bong-ro': 'Bóng rổ', 'cau-long': 'Cầu lông', tennis: 'Tennis',
  'da-ngoai': 'Dã ngoại', 'di-bien': 'Đi biển', 'du-lich': 'Du lịch', 'di-hoc': 'Đi học', 'hang-ngay': 'Hằng ngày',
};
export const GENDERS = { nam: 'Nam', nu: 'Nữ', unisex: 'Unisex' };
export const STATUSES = { moi: 'Mới', 'da-xac-nhan': 'Đã xác nhận', 'dang-giao': 'Đang giao', 'da-giao': 'Đã giao', 'da-huy': 'Đã hủy' };
export const NEXT_STATUS = { moi: ['da-xac-nhan', 'da-huy'], 'da-xac-nhan': ['dang-giao', 'da-huy'], 'dang-giao': ['da-giao', 'da-huy'], 'da-giao': [], 'da-huy': [] };

/** 34 tỉnh, thành phố từ 1/7/2025 */
export const PROVINCES = ['Thành phố Hồ Chí Minh', 'Hà Nội', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ', 'Huế', 'An Giang', 'Bắc Ninh', 'Cà Mau', 'Cao Bằng',
  'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp', 'Gia Lai', 'Hà Tĩnh', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lâm Đồng', 'Lạng Sơn', 'Lào Cai',
  'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi', 'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thái Nguyên', 'Thanh Hóa', 'Tuyên Quang', 'Vĩnh Long'];

/** Danh sách đề xuất: phường thuộc các quận nội thành cũ. Sửa được trong trang quản trị. */
export const INNER_WARDS = ['Sài Gòn', 'Tân Định', 'Bến Thành', 'Cầu Ông Lãnh', 'Bàn Cờ', 'Xuân Hòa', 'Nhiêu Lộc', 'Xóm Chiếu', 'Khánh Hội', 'Vĩnh Hội',
  'Chợ Quán', 'An Đông', 'Chợ Lớn', 'Bình Tây', 'Bình Tiên', 'Bình Phú', 'Phú Lâm', 'Tân Thuận', 'Phú Thuận', 'Tân Mỹ', 'Tân Hưng',
  'Chánh Hưng', 'Phú Định', 'Bình Đông', 'Diên Hồng', 'Vườn Lài', 'Hòa Hưng', 'Minh Phụng', 'Bình Thới', 'Hòa Bình', 'Phú Thọ',
  'Đông Hưng Thuận', 'Trung Mỹ Tây', 'Tân Thới Hiệp', 'Thới An', 'An Phú Đông', 'Gia Định', 'Bình Thạnh', 'Bình Lợi Trung', 'Thạnh Mỹ Tây', 'Bình Quới',
  'Hạnh Thông', 'An Nhơn', 'Gò Vấp', 'An Hội Đông', 'Thông Tây Hội', 'An Hội Tây', 'Đức Nhuận', 'Cầu Kiệu', 'Phú Nhuận',
  'Tân Sơn Hòa', 'Tân Sơn Nhất', 'Tân Hòa', 'Bảy Hiền', 'Tân Bình', 'Tân Sơn', 'Tây Thạnh', 'Tân Sơn Nhì', 'Phú Thọ Hòa', 'Tân Phú', 'Phú Thạnh',
  'An Lạc', 'Bình Tân', 'Tân Tạo', 'Bình Trị Đông', 'Bình Hưng Hòa'].sort((a, b) => a.localeCompare(b, 'vi'));

/** Ngày giờ Việt Nam (UTC+7) dạng YYYY-MM-DD */
export const vnDate = (d = new Date()) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
