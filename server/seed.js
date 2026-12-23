// Nạp dữ liệu ban đầu từ các file trong "File Spec" và mẫu 3D trong "Images".
// Chỉ chạy khi database còn trống, không bao giờ ghi đè dữ liệu đã có.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { openDb, ROOT } from './db.js';
import { setSetting, tx } from '../js/core/store.js';
import { hashPassword } from './auth.js';
import { INNER_WARDS, searchText, slugify, SPORTS } from '../js/core/util.js';

const spec = (f) => fs.readFileSync(path.join(ROOT, 'File Spec', f), 'utf8').replace(/\r\n/g, '\n').normalize('NFC');
const HOLE = /\[ĐIỀN:/;
const CATS = { 'Giày thể thao': 'giay', 'Dép thể thao': 'dep', 'Balo thể thao': 'balo', 'Quần thể thao': 'quan', 'Áo thể thao': 'ao' };
const PAGE_URL = { '01-trang-chu.md': 'index.html', '02-ve-chung-toi.md': 've-chung-toi.html', '03-san-pham.md': 'danh-muc.html', '04-chinh-sach-ban-hang.md': 'chinh-sach.html' };
const POLICY = ['cs-dat-hang', 'cs-thanh-toan', 'cs-van-chuyen', 'cs-kiem-hang', 'cs-doi-hang', 'cs-bao-mat', 'cs-ho-tro'];

const section = (md, title) => md.split(/^## /m).find((s) => s.startsWith(title + '\n'))?.slice(title.length + 1).trim() ?? '';
const field = (block, name) => {
  const v = block.match(new RegExp(`\\*\\*${name}(?::\\*\\*|\\*\\* —) *(.+)`))?.[1].trim();
  return v && !HOLE.test(v) ? v : '';
};
const table = (md) => md.split('\n').filter((l) => /^\|/.test(l) && !/^\|[-| ]+\|$/.test(l)).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));

/** Bỏ ghi chú, ảnh, dòng chưa điền; đổi link .md thành địa chỉ trang; thay "Theo chân trang" bằng biến */
function pageText(md) {
  const vars = { 'Điện thoại': 'hotline', Email: 'email', Zalo: 'zalo', 'Địa chỉ': 'address', 'Giờ hỗ trợ': 'opening_hours' };
  return md.replace(/<!--[\s\S]*?-->/g, '').split('\n')
    .filter((l) => !HOLE.test(l) && !/^!\[/.test(l) && !/^\[.*\]\(\d\d-.*\)/.test(l))
    .map((l) => l.replace(/\*\*(.+?)\*\* — Theo chân trang/, (m, k) => `**${k}** — {{${vars[k]}}}`)
      .replace(/\]\((\d\d-[^)#]+\.md)[^)]*\)/g, (m, f) => `](${PAGE_URL[f]})`))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function seed(db, { copyFiles = true, adminPassword = process.env.ADMIN_PASSWORD, log = console.log } = {}) {
  if (db.prepare('SELECT COUNT(*) n FROM products').get().n) return false;
  const home = spec('01-trang-chu.md'), about = spec('02-ve-chung-toi.md'), goods = spec('03-san-pham.md'), policy = spec('04-chinh-sach-ban-hang.md');
  const holes = [home, about, goods, policy].map((t) => (t.match(/\[ĐIỀN:/g) ?? []).length);
  const pw = adminPassword || randomBytes(6).toString('hex');

  tx(db, () => {
    // Danh mục và sản phẩm
    const featured = [...section(home, 'Sản phẩm nổi bật').matchAll(/^### (.+)$/gm)].map((m) => m[1]);
    const addProduct = db.prepare(`INSERT INTO products (code, slug, name, category_id, gender, description, material, highlights, capacity, search_text, price, model_path, thumb_path, color_name, is_featured)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const addSport = db.prepare('INSERT INTO product_sports VALUES (?, ?)');
    const addVariant = db.prepare('INSERT INTO variants (product_id, size, stock) VALUES (?, ?, 20)');
    Object.entries(CATS).forEach(([title, slug], i) => {
      const [intro, ...blocks] = section(goods, title).split(/^### /m);
      const cat = db.prepare('INSERT INTO categories (slug, name, description, sort_order) VALUES (?, ?, ?, ?)').run(slug, title, intro.trim(), i).lastInsertRowid;
      for (const b of blocks) {
        const name = b.slice(0, b.indexOf('\n')).trim(), s = slugify(name), code = field(b, 'Mã');
        const desc = b.split('\n').slice(1).find((l) => l.trim() && !/^[!\-]/.test(l)) ?? '';
        const price = Number(field(b, 'Giá bán').replace(/\D/g, ''));
        if (!code || !price) throw new Error(`Thiếu mã hoặc giá: ${name}`);
        const id = addProduct.run(code, s, name, cat, slugify(field(b, 'Đối tượng')), desc.trim(), field(b, 'Chất liệu'), field(b, 'Đặc điểm nổi bật'), field(b, 'Dung tích') || null,
          searchText(name, code), price, `assets/models/${s}.glb`, `assets/images/thumbs/${s}.png`, field(b, 'Màu sắc'), featured.includes(name) ? 1 : 0).lastInsertRowid;
        for (const sp of field(b, 'Môn').split(',').map(slugify)) {
          if (!SPORTS[sp]) throw new Error(`Môn lạ: ${sp} (${name})`);
          addSport.run(id, sp);
        }
        for (const size of (field(b, 'Kích cỡ') || 'Freesize').split(',')) addVariant.run(id, size.trim());
        if (copyFiles) fs.copyFileSync(path.join(ROOT, 'Images', title, `WBDTT_${name}.glb`), path.join(ROOT, 'assets', 'models', `${s}.glb`));
      }
    });

    // Cài đặt chung
    const guide = section(goods, 'Hướng dẫn chọn size').split(/^### /m), care = section(goods, 'Bảo quản'), foot = section(home, 'Chân trang');
    const guideOf = (t) => JSON.stringify(table(guide.find((g) => g.startsWith(t + '\n')) ?? ''));
    const yt = field(foot, 'Video giới thiệu').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1] ?? '';
    const settings = {
      shop_name: 'Bình Sport', slogan: 'Năng động mỗi ngày', hotline: field(section(home, 'Đầu trang'), 'Hotline').replace(/\s*\(.*\)/, ''),
      zalo: field(foot, 'Zalo'), facebook: field(foot, 'Facebook'), email: field(foot, 'Email'), opening_hours: field(foot, 'Giờ hỗ trợ'), address: field(foot, 'Địa chỉ'),
      map_embed_url: field(foot, 'Bản đồ'), youtube_channel_url: field(foot, 'Kênh YouTube'), youtube_video_id: yt,
      announcement: 'Nhận hàng mới trả tiền, miễn phí giao hàng nội thành TP. Hồ Chí Minh', shipping_fee: 40000,
      free_ship_province: 'Thành phố Hồ Chí Minh', free_ship_wards: JSON.stringify(INNER_WARDS),
      size_guide_shoes: guideOf('Giày và dép'), size_guide_men: guideOf('Áo và quần nam, unisex'), size_guide_women: guideOf('Áo và quần nữ'),
      care_giay: field(care, 'Giày'), care_dep: field(care, 'Dép'), care_balo: field(care, 'Balo'), care_quan: field(care, 'Áo và quần'), care_ao: field(care, 'Áo và quần'),
      home_intro: (home.match(/^Chào mừng.+$/m)?.[0] ?? '').replaceAll('**', ''),
      home_promises: JSON.stringify([...section(home, 'Mua sắm yên tâm').matchAll(/\*\*(.+?)\*\* — (.+)/g)].map((m) => [m[1], m[2]])),
    };
    for (const [k, v] of Object.entries(settings)) setSetting(db, k, v);

    // Trang nội dung
    const addPage = db.prepare('INSERT INTO pages (slug, group_name, title, content, sort_order) VALUES (?, ?, ?, ?, ?)');
    addPage.run('ve-chung-toi', 'gioi-thieu', 'Về chúng tôi', pageText(about.replace(/^# .+\n/, '')), 0);
    const parts = policy.split(/^## \d+\. /m).slice(1);
    if (parts.length !== POLICY.length) throw new Error(`File chính sách có ${parts.length} mục, cần ${POLICY.length}`);
    parts.forEach((p, i) => addPage.run(POLICY[i], 'chinh-sach', p.slice(0, p.indexOf('\n')).trim(), pageText(p.slice(p.indexOf('\n'))), i));

    db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run('admin', hashPassword(pw));
  });

  const n = db.prepare('SELECT COUNT(*) n FROM products').get().n;
  log(`✔ Đã nạp ${n} sản phẩm. Còn ${holes.reduce((a, b) => a + b)} chỗ [ĐIỀN: …] trong File Spec, web sẽ ẩn các chỗ này.`);
  if (copyFiles) {
    fs.writeFileSync(path.join(ROOT, 'data', 'tai-khoan-admin.txt'), `Trang quản trị: http://localhost:3000/admin\nTên đăng nhập: admin\nMật khẩu: ${pw}\n`);
    log('✔ Tài khoản quản trị được ghi trong data/tai-khoan-admin.txt');
  }
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'server', 'seed.js')) {
  if (!seed(openDb())) console.log('Database đã có dữ liệu, không thay đổi gì.');
}
