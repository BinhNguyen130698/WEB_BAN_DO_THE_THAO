// Danh mục, sản phẩm, nội dung trang, cài đặt công khai
import { getSettings } from './store.js';
import { fold, GENDERS, HttpError, PROVINCES, SPORTS } from './util.js';

const PER_PAGE = 12;
const PRICE = 'COALESCE(p.sale_price, p.price)';
export const CARD = `p.id, p.code, p.slug, p.name, p.gender, p.description, p.price, p.sale_price, p.thumb_path, p.model_path, c.slug AS category,
  (SELECT COALESCE(SUM(stock), 0) FROM variants v WHERE v.product_id = p.id AND v.is_active = 1) AS stock`;
const SORT = {
  moi: 'p.id DESC', 'gia-tang': `${PRICE}, p.id`, 'gia-giam': `${PRICE} DESC, p.id`, 'mac-dinh': 'c.sort_order, p.id',
  'ban-chay': "(SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi JOIN variants v ON v.id = oi.variant_id JOIN orders o ON o.id = oi.order_id WHERE v.product_id = p.id AND o.status <> 'da-huy') DESC, p.id",
};

const list = (v) => (v ? String(v).split(',').filter(Boolean).slice(0, 20) : []);
const marks = (a) => a.map(() => '?').join(',');

export function withSports(db, rows) {
  const q = db.prepare('SELECT sport FROM product_sports WHERE product_id = ?');
  return rows.map((r) => ({ ...r, sports: q.all(r.id).map((x) => x.sport) }));
}

/** Lọc "Nam" hoặc "Nữ" hiện cả hàng Unisex */
export function findProducts(db, query, { all = false } = {}) {
  const where = all ? ['1 = 1'] : ['p.is_active = 1'], args = [];
  for (const word of fold(query.q).split(/\s+/).filter(Boolean).slice(0, 8)) {
    where.push("p.search_text LIKE ? ESCAPE '\\'"); args.push(`%${word.replace(/[\\%_]/g, '\\$&')}%`);
  }
  const cats = list(query.category), sports = list(query.sport), sizes = list(query.size);
  const genders = list(query.gender).filter((g) => GENDERS[g]);
  if (cats.length) { where.push(`c.slug IN (${marks(cats)})`); args.push(...cats); }
  if (genders.length) { const g = [...new Set([...genders, 'unisex'])]; where.push(`p.gender IN (${marks(g)})`); args.push(...g); }
  if (sports.length) { where.push(`EXISTS (SELECT 1 FROM product_sports s WHERE s.product_id = p.id AND s.sport IN (${marks(sports)}))`); args.push(...sports); }
  if (sizes.length) { where.push(`EXISTS (SELECT 1 FROM variants v WHERE v.product_id = p.id AND v.is_active = 1 AND v.stock > 0 AND v.size IN (${marks(sizes)}))`); args.push(...sizes); }
  const min = Number(query.min), max = Number(query.max);
  if (query.min && min >= 0) { where.push(`${PRICE} >= ?`); args.push(min); }
  if (query.max && max > 0) { where.push(`${PRICE} <= ?`); args.push(max); }
  if (query.featured) where.push('p.is_featured = 1');

  const from = `FROM products p JOIN categories c ON c.id = p.category_id WHERE ${where.join(' AND ')}`;
  const total = db.prepare(`SELECT COUNT(*) n ${from}`).get(...args).n;
  const limit = Math.min(Math.max(parseInt(query.limit) || PER_PAGE, 1), 100);
  const pages = Math.max(1, Math.ceil(total / limit)), page = Math.min(Math.max(parseInt(query.page) || 1, 1), pages);
  const sort = Object.hasOwn(SORT, query.sort ?? '') ? SORT[query.sort] : SORT['mac-dinh'];
  const items = db.prepare(`SELECT ${CARD}${all ? ', p.is_active, p.is_featured' : ''} ${from} ORDER BY ${sort} LIMIT ? OFFSET ?`).all(...args, limit, (page - 1) * limit);
  return { items: withSports(db, items), total, page, pages };
}

export function getProduct(db, slug) {
  const p = db.prepare(`SELECT p.*, c.slug AS category, c.name AS category_name FROM products p JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND p.is_active = 1`).get(slug);
  if (!p) return null;
  const { search_text, is_active, category_id, created_at, ...rest } = p;
  return {
    ...withSports(db, [rest])[0],
    variants: db.prepare('SELECT id, size, stock FROM variants WHERE product_id = ? AND is_active = 1 ORDER BY id').all(p.id),
  };
}

const PUBLIC = ['shop_name', 'slogan', 'hotline', 'zalo', 'facebook', 'email', 'address', 'opening_hours', 'announcement', 'map_embed_url', 'youtube_video_id', 'youtube_channel_url', 'shipping_fee', 'free_ship_province', 'home_intro', 'care_giay', 'care_dep', 'care_balo', 'care_quan', 'care_ao'];
const PUBLIC_JSON = ['free_ship_wards', 'size_guide_shoes', 'size_guide_men', 'size_guide_women', 'home_promises'];

export function publicSettings(db) {
  const s = getSettings(db);
  return {
    ...Object.fromEntries(PUBLIC.map((k) => [k, s[k] ?? ''])),
    ...Object.fromEntries(PUBLIC_JSON.map((k) => [k, JSON.parse(s[k] || '[]')])),
    categories: db.prepare('SELECT slug, name, description FROM categories ORDER BY sort_order').all(),
    sports: SPORTS, genders: GENDERS, provinces: PROVINCES,
  };
}

export default function routes(route) {
  route('GET', '/api/categories', ({ db }) => db.prepare('SELECT slug, name, description FROM categories ORDER BY sort_order').all());
  route('GET', '/api/products', ({ db, query }) => findProducts(db, query));
  route('GET', '/api/products/:slug', ({ db, params }) => {
    const p = getProduct(db, params.slug);
    if (!p) throw new HttpError(404, 'Không tìm thấy sản phẩm.');
    const related = db.prepare(`SELECT ${CARD} FROM products p JOIN categories c ON c.id = p.category_id
      WHERE p.is_active = 1 AND p.id <> ? AND (? = 'unisex' OR p.gender IN (?, 'unisex')) AND EXISTS (SELECT 1 FROM product_sports a JOIN product_sports b ON a.sport = b.sport WHERE a.product_id = p.id AND b.product_id = ?)
      ORDER BY (c.slug = ?), p.is_featured DESC, p.id LIMIT 4`).all(p.id, p.gender, p.gender, p.id, p.category);
    return { ...p, related: withSports(db, related) };
  });
  route('GET', '/api/settings/public', ({ db }) => publicSettings(db));
  route('GET', '/api/pages', ({ db, query }) => db.prepare('SELECT slug, title, content FROM pages WHERE group_name = ? ORDER BY sort_order').all(query.group ?? ''));
  route('GET', '/api/pages/:slug', ({ db, params }) => {
    const p = db.prepare('SELECT slug, title, content, updated_at FROM pages WHERE slug = ?').get(params.slug);
    if (!p) throw new HttpError(404, 'Không tìm thấy trang.');
    return p;
  });
}
