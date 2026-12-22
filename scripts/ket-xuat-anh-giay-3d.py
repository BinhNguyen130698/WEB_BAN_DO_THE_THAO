"""Kết xuất ảnh sản phẩm từ các tệp GLB giày thể thao trong dự án.

Yêu cầu: Python 3, NumPy và Pillow.
Chạy: python scripts/ket-xuat-anh-giay-3d.py
"""

import argparse
import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "Giày thể thao"
OUTPUT = SOURCE / "Ảnh 3D"
MODELS = [
    ("Sprint X Nam", "giay-chay-bo-sprint-x-nam"),
    ("Cloud Step Nữ", "giay-chay-bo-cloud-step-nu"),
    ("Gym Power Flex Unisex", "giay-tap-gym-power-flex-unisex"),
    ("Air Jump Nam", "giay-bong-ro-air-jump-nam"),
    ("Speed Court Unisex", "giay-cau-long-speed-court-unisex"),
]
# Thông số bề mặt tương ứng với các mẫu trong tao-giay-3d.mjs.
# width, toeH, instepH, collarH, outsoleT, midsoleT, heelExtra,
# toeSpring, toeCapX, heelCapX, số hàng dây, khoảng cách, cổ cao, điểm đầu dây
DETAILS = {
    "Sprint": (0.95, .34, .60, .66, .06, .17, .15, .17, .58, -.86, 5, .13, False, None),
    "Cloud": (0.92, .33, .58, .64, .05, .17, .10, .15, .60, -.86, 4, .14, False, None),
    "Gym": (1.05, .36, .60, .68, .07, .11, .02, .07, .60, -.84, 3, .12, False, None),
    "Air": (1.00, .36, .66, 1.12, .06, .17, .10, .13, .58, -.83, 5, .12, True, -.12),
    "Speed": (1.00, .33, .58, .62, .09, .08, .03, .10, .56, -.86, 5, .13, False, None),
}


def unit(vector):
    return np.asarray(vector, dtype=np.float64) / np.linalg.norm(vector)


def read_glb(filename):
    """Đọc các lưới và vật liệu của GLB do tao-giay-3d.mjs tạo."""
    data = filename.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data)
    if (magic, version, length) != (b"glTF", 2, len(data)):
        raise ValueError(f"GLB không hợp lệ: {filename}")
    json_length, json_type = struct.unpack_from("<II", data, 12)
    if json_type != 0x4E4F534A:
        raise ValueError("Thiếu khối JSON")
    doc = json.loads(data[20:20 + json_length])
    start = 20 + json_length
    bin_length, bin_type = struct.unpack_from("<II", data, start)
    if bin_type != 0x004E4942:
        raise ValueError("Thiếu khối BIN")
    binary = memoryview(data)[start + 8:start + 8 + bin_length]

    def accessor(index):
        a = doc["accessors"][index]
        v = doc["bufferViews"][a["bufferView"]]
        dtype = {5126: "<f4", 5123: "<u2", 5125: "<u4"}[a["componentType"]]
        size = {"VEC3": 3, "SCALAR": 1}[a["type"]]
        if "byteStride" in v:
            raise ValueError("Chưa hỗ trợ accessor có byteStride")
        offset = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(binary, dtype=dtype, count=a["count"] * size,
                             offset=offset).reshape(-1, size)

    meshes = []
    # Các GLB của dự án dùng các nút con ở hệ tọa độ gốc.
    for node in doc["nodes"]:
        if any(k in node for k in ("matrix", "translation", "rotation", "scale")):
            raise ValueError("GLB có phép biến đổi nút chưa được hỗ trợ")
        if "mesh" not in node:
            continue
        mesh = doc["meshes"][node["mesh"]]
        for primitive in mesh["primitives"]:
            attr = primitive["attributes"]
            mat = doc["materials"][primitive["material"]]["pbrMetallicRoughness"]
            meshes.append({
                "name": mesh.get("name", ""),
                "pos": accessor(attr["POSITION"]).astype(np.float64),
                "normal": accessor(attr["NORMAL"]).astype(np.float64),
                "tri": accessor(primitive["indices"]).reshape(-1, 3).astype(np.int32),
                "color": np.array(mat["baseColorFactor"][:3]),
            })
    return meshes


VIEW = unit([0.48, 0.53, 0.78])
RIGHT = unit(np.cross([0, 1, 0], VIEW))
UP = unit(np.cross(VIEW, RIGHT))
KEY = unit([-3, 7, 4])
FILL = unit([4, 2, 1])
RIM = unit([-1, 3, -4])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def shoe_surface(x, z, d):
    """Chiều cao mu giày tại tọa độ x, z trước khi đặt dây."""
    width, toe, instep, collar, out, mid, heel, spring, _, _, _, _, high, _ = d
    u = np.clip((x + 1.3) / 2.6, 0, 1)
    h = (toe + (instep - toe) * smooth(.97, .5, u)
         + (collar - instep) * smooth(.55 if high else .5, .26 if high else .22, u))
    hw = width * (.30 + .14 * np.exp(-((u - .72) / .25) ** 2)
                  - .035 * np.exp(-((u - .45) / .12) ** 2)
                  + .03 * np.exp(-((u - .12) / .15) ** 2)) * .97
    r = np.maximum(0, 1 - np.abs(np.clip(x / 1.248, -1, 1)) ** (2 / .55)) ** (.55 / 2)
    ratio = np.clip(z / (hw * np.maximum(r, 1e-6)), -1, 1)
    cy = r * np.maximum(0, 1 - np.abs(ratio) ** (2 / .6)) ** (.6 / 2)
    k = 1 + (1 / np.maximum(r, .6) - 1) * smooth(-.13, -.715, x)
    base = out + mid + heel * (1 - u) ** 1.5 - .04
    return base + h * cy * k + spring * np.maximum(0, (x - .39) / .975) ** 2


def lace_geometry(details, color):
    """Dựng dây đan chéo bám theo mu giày."""
    width, _, _, _, _, _, _, _, _, _, count, gap, high, start = details
    xc, rx = (-.55 * 1.3, .27 * 1.3) if high else (-.5 * 1.3, .32 * 1.3)
    first = start if start is not None else xc + rx + .1
    xs = first + np.arange(count) * gap
    u = np.clip((xs + 1.3) / 2.6, 0, 1)
    zs = width * (.30 + .14 * np.exp(-((u - .72) / .25) ** 2)
                  - .035 * np.exp(-((u - .45) / .12) ** 2)
                  + .03 * np.exp(-((u - .12) / .15) ** 2)) * .42 * 1.12
    paths = []
    for i in range(count - 1):
        for side in (-1, 1):
            over = (side == 1) == (i % 2 == 0)
            paths.append((xs[i], side * zs[i], xs[i + 1], -side * zs[i + 1],
                          .032 if over else .004))
    paths.append((xs[-1], -zs[-1], xs[-1], zs[-1], .006))
    vertices, normals, triangles = [], [], []
    steps, sides, radius = 24, 10, .0155
    t = np.linspace(0, 1, steps + 1)
    for x0, z0, x1, z1, lift in paths:
        x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
        y = shoe_surface(x, z, details) + .012 + lift * np.sin(np.pi * t)
        centers = np.column_stack((x, y, z))
        tangent = np.gradient(centers, axis=0)
        tangent /= np.maximum(np.linalg.norm(tangent, axis=1, keepdims=True), 1e-9)
        lateral = np.cross(tangent, [0, 1, 0])
        lateral /= np.maximum(np.linalg.norm(lateral, axis=1, keepdims=True), 1e-9)
        vertical = np.cross(lateral, tangent)
        base = len(vertices)
        for j in range(steps + 1):
            for k in range(sides):
                angle = 2 * math.pi * k / sides
                n = lateral[j] * math.cos(angle) + vertical[j] * math.sin(angle)
                vertices.append(centers[j] + radius * n)
                normals.append(n)
        for j in range(steps):
            for k in range(sides):
                a = base + j * sides + k
                b = base + j * sides + (k + 1) % sides
                triangles.extend(((a, b, b + sides), (a, b + sides, a + sides)))
    return {"name": "Dây giày", "pos": np.array(vertices), "normal": np.array(normals),
            "tri": np.array(triangles, dtype=np.int32), "color": color}


def place(meshes):
    placed, transforms = [], []
    # Hai chiếc đặt lệch nhau để nhìn rõ cả mũi, thân và cổ giày.
    for foot, (yaw, mirror, offset) in enumerate([
        (12, -1, [-0.92, 0, -0.46]),
        (-6, 1, [0.72, 0, 0.45]),
    ]):
        a = math.radians(yaw)
        rotation = np.array([[math.cos(a), 0, math.sin(a)],
                             [0, 1, 0],
                             [-math.sin(a), 0, math.cos(a)]])
        transform = rotation @ np.diag([1, 1, mirror])
        transforms.append((transform, np.array(offset)))
        for m in meshes:
            pos = m["pos"] @ transform.T + offset
            normal = m["normal"] @ transform.T
            normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-9)
            placed.append({**m, "pos": pos, "normal": normal, "foot": foot})
    return placed, transforms


def shade(normal, color):
    # Vật liệu GLB hai mặt. Hướng pháp tuyến về phía camera khi cần.
    n = normal.copy()
    n[(n @ VIEW) < 0] *= -1
    diffuse = (0.31 + 0.12 * (n[:, 1] * 0.5 + 0.5)
               + 0.47 * np.maximum(n @ KEY, 0)
               + 0.18 * np.maximum(n @ FILL, 0)
               + 0.14 * np.maximum(n @ RIM, 0))
    half = unit(KEY + VIEW)
    specular = (0.055 * np.maximum(n @ half, 0) ** 42
                + 0.025 * np.maximum(n @ half, 0) ** 8)
    rgb = color[None, :] * diffuse[:, None] + specular[:, None]
    # Nén vùng sáng nhẹ để giữ chi tiết của đế trắng.
    return (rgb / (1 + 0.35 * np.maximum(rgb - 0.8, 0))).astype(np.float32)


def projection(meshes, width, height):
    points = np.concatenate([m["pos"] for m in meshes])
    x, y = points @ RIGHT, points @ UP
    scale = min(width * 0.84 / (x.max() - x.min()),
                height * 0.73 / (y.max() - y.min()))
    cx = width * 0.5 - (x.min() + x.max()) * 0.5 * scale
    cy = height * 0.47 + (y.min() + y.max()) * 0.5 * scale

    def project(p):
        return np.column_stack((cx + (p @ RIGHT) * scale,
                                cy - (p @ UP) * scale,
                                p @ VIEW))

    return project, scale, cx, cy


def draw_mesh(screen, colors, tri, depth, canvas, tags, tag):
    """Raster hóa tam giác có bộ đệm độ sâu và nội suy màu."""
    height, width = depth.shape
    for ia, ib, ic in tri:
        a, b, c = screen[ia], screen[ib], screen[ic]
        x0 = max(0, int(math.floor(min(a[0], b[0], c[0]))))
        x1 = min(width - 1, int(math.ceil(max(a[0], b[0], c[0]))))
        y0 = max(0, int(math.floor(min(a[1], b[1], c[1]))))
        y1 = min(height - 1, int(math.ceil(max(a[1], b[1], c[1]))))
        if x0 > x1 or y0 > y1:
            continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-8:
            continue
        yy, xx = np.ogrid[y0:y1 + 1, x0:x1 + 1]
        u = ((b[1] - c[1]) * (xx + 0.5 - c[0])
             + (c[0] - b[0]) * (yy + 0.5 - c[1])) / den
        v = ((c[1] - a[1]) * (xx + 0.5 - c[0])
             + (a[0] - c[0]) * (yy + 0.5 - c[1])) / den
        w = 1 - u - v
        z = u * a[2] + v * b[2] + w * c[2]
        region = depth[y0:y1 + 1, x0:x1 + 1]
        mask = (u >= -1e-7) & (v >= -1e-7) & (w >= -1e-7) & (z > region)
        if not mask.any():
            continue
        region[mask] = z[mask]
        tags[y0:y1 + 1, x0:x1 + 1][mask] = tag
        area = canvas[y0:y1 + 1, x0:x1 + 1]
        area[mask] = (u[mask, None] * colors[ia] + v[mask, None] * colors[ib]
                      + w[mask, None] * colors[ic])


def shadows(meshes, project, width, height, scale):
    shadow = Image.new("L", (width, height), 0)
    contact = Image.new("L", (width, height), 0)
    draw_shadow, draw_contact = ImageDraw.Draw(shadow), ImageDraw.Draw(contact)
    for m in meshes:
        p = m["pos"].copy()
        p[:, 0] -= p[:, 1] * KEY[0] / KEY[1]
        p[:, 2] -= p[:, 1] * KEY[2] / KEY[1]
        p[:, 1] = 0
        xy = project(p)[:, :2]
        for t in m["tri"]:
            draw_shadow.polygon([tuple(xy[i]) for i in t], fill=255)
        if m["name"] == "Đế ngoài":
            p = m["pos"].copy()
            p[:, 1] = 0
            xy = project(p)[:, :2]
            for t in m["tri"]:
                draw_contact.polygon([tuple(xy[i]) for i in t], fill=255)
    blur = float(max(1, scale / 55))
    return (0.20 * np.asarray(shadow.filter(ImageFilter.GaussianBlur(blur)), dtype=np.float32)
            + 0.22 * np.asarray(contact.filter(ImageFilter.GaussianBlur(blur * 0.42)), dtype=np.float32)
            + 0.10 * np.asarray(contact.filter(ImageFilter.GaussianBlur(blur * 1.15)), dtype=np.float32)) / 255


def ambient_occlusion(depth, scale):
    valid = np.isfinite(depth)
    height, width = depth.shape
    result = np.zeros(depth.shape, dtype=np.float32)
    for radius in (max(2, int(scale * 0.009)), max(3, int(scale * 0.022)),
                   max(5, int(scale * 0.045))):
        for angle in range(0, 360, 45):
            dx = int(round(radius * math.cos(math.radians(angle))))
            dy = int(round(radius * math.sin(math.radians(angle))))
            x0, x1 = max(0, -dx), min(width, width - dx)
            y0, y1 = max(0, -dy), min(height, height - dy)
            a = depth[y0:y1, x0:x1]
            b = depth[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
            ok = valid[y0:y1, x0:x1] & valid[y0 + dy:y1 + dy, x0 + dx:x1 + dx]
            delta = np.zeros_like(a)
            np.subtract(b, a, out=delta, where=ok)
            bias = 0.016 + radius / scale * 0.7
            occ = np.clip((delta - bias) / 0.085, 0, 1) * np.clip((0.48 - delta) / 0.30, 0, 1)
            result[y0:y1, x0:x1] += occ * ok
    return np.clip(result / 24, 0, 1)


def linear_to_srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def surface_details(canvas, depth, tags, transforms, details, scale, cx, cy):
    """Thêm vân dệt và đường chỉ mảnh theo tọa độ trên bề mặt giày."""
    width, _, _, _, out, mid, heel, spring, toe_x, heel_x, *_ = details
    for foot, (transform, offset) in enumerate(transforms):
        for kind in (1, 2, 3):
            rows, cols = np.where(tags == 8 * foot + kind)
            if not len(rows):
                continue
            world = (((cols[:, None] + .5 - cx) / scale) * RIGHT
                     + ((cy - rows[:, None] - .5) / scale) * UP
                     + depth[rows, cols, None] * VIEW)
            local = (world - offset) @ transform
            x, y, z = local.T
            u = np.clip((x + 1.3) / 2.6, 0, 1)
            base = out + mid + heel * (1 - u) ** 1.5 + spring * np.maximum(0, (x - .39) / .975) ** 2
            arc = np.arctan2(z, np.maximum(y - base + .04, .018)) * .45
            if kind == 1:
                # Hai hướng sợi nhỏ trên phần vải.
                weave = (np.sin(2 * np.pi * (x * 38 + arc * 13))
                         * np.sin(2 * np.pi * (arc * 46 - x * 9)))
                gain = 1 + .065 * weave
                # Đường ráp thân ở sát đế và các mũi chỉ.
                seam_y = base + .10 + .10 * np.exp(-((x + .72) / .43) ** 2) + .025 * (x + .3) ** 2
                d = y - seam_y
                fade = (smooth(-1.03, -.91, x) * (1 - smooth(.53, .68, x))
                        * smooth(width * .17, width * .23, np.abs(z)))
                seam = np.exp(-(d / .007) ** 2)
                thread = np.exp(-((d - .024) / .006) ** 2)
                dash = smooth(-.25, .35, np.cos(2 * np.pi * x / .054))
                gain *= 1 - .27 * seam * fade + .25 * thread * dash * fade
            else:
                # Hạt nhỏ trên miếng bọc mũi và gót.
                grain = (np.sin(x * 440 + arc * 173) * np.sin(arc * 397 - x * 119))
                gain = 1 + .038 * grain
                edge = (toe_x if kind == 2 else heel_x) * 1.3 * (1 + .032 / 1.248)
                inward = (x - edge) * (1 if kind == 2 else -1)
                seam = np.exp(-(inward / .008) ** 2)
                thread = np.exp(-((inward - .030) / .006) ** 2)
                dash = smooth(-.25, .35, np.cos(2 * np.pi * arc / .050))
                gain *= 1 - .24 * seam + .27 * thread * dash
            canvas[rows, cols] *= gain[:, None]


def render(source, width, height):
    details = next(value for key, value in DETAILS.items() if key in source.name)
    original = read_glb(source)
    lace = next(m for m in original if m["name"] == "Dây giày")
    original = [m for m in original if m["name"] != "Dây giày"]
    original.append(lace_geometry(details, lace["color"]))
    meshes, transforms = place(original)
    project, scale, cx, cy = projection(meshes, width, height)
    depth = np.full((height, width), -np.inf, dtype=np.float32)
    tags = np.full((height, width), -1, dtype=np.int8)
    canvas = np.zeros((height, width, 3), dtype=np.float32)
    for m in meshes:
        kind = {"Thân giày": 1, "Mũi giày": 2, "Gót giày": 3}.get(m["name"], 0)
        draw_mesh(project(m["pos"]), shade(m["normal"], m["color"]),
                  m["tri"], depth, canvas, tags, 8 * m["foot"] + kind)
    valid = np.isfinite(depth)
    if not valid.any():
        raise ValueError("Không có điểm ảnh của mô hình")
    surface_details(canvas, depth, tags, transforms, details, scale, cx, cy)
    ao = ambient_occlusion(depth, scale)
    canvas *= (1 - 0.36 * ao[:, :, None])
    yy, xx = np.ogrid[0:height, 0:width]
    xn, yn = xx / width, yy / height
    glow = np.exp(-((xn - 0.40) ** 2 / 0.34 + (yn - 0.32) ** 2 / 0.48))
    bg = np.empty((height, width, 3), dtype=np.float32)
    for k, (base, light) in enumerate(zip((220, 224, 230), (27, 24, 18))):
        bg[:, :, k] = base + light * glow - 2 * yn
    shadow = shadows(meshes, project, width, height, scale)
    bg *= (1 - shadow[:, :, None])
    bg[valid] = linear_to_srgb(canvas[valid]) * 255
    return Image.fromarray(np.clip(bg, 0, 255).astype(np.uint8), "RGB")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--width", type=int, default=1400)
    parser.add_argument("--height", type=int, default=1050)
    parser.add_argument("--supersample", type=float, default=1.5)
    parser.add_argument("--only", help="Chỉ xuất mẫu có tên chứa chuỗi này")
    args = parser.parse_args()
    if args.width < 1 or args.height < 1 or args.supersample < 1:
        parser.error("Kích thước phải dương và supersample phải từ 1 trở lên")
    (OUTPUT / "PNG").mkdir(parents=True, exist_ok=True)
    for label, slug in MODELS:
        if args.only and args.only.casefold() not in label.casefold():
            continue
        matches = list(SOURCE.glob(f"*{label}.glb"))
        if len(matches) != 1:
            raise ValueError(f"Cần đúng một GLB cho {label}, tìm thấy {len(matches)}")
        print(f"Đang kết xuất {label}...", flush=True)
        im = render(matches[0], round(args.width * args.supersample),
                    round(args.height * args.supersample))
        im = im.resize((args.width, args.height), Image.Resampling.LANCZOS)
        im.save(OUTPUT / (slug + ".webp"), "WEBP", quality=92, method=6)
        im.save(OUTPUT / "PNG" / (slug + ".png"), "PNG", optimize=True)
        print(f"Đã lưu {slug}", flush=True)


if __name__ == "__main__":
    main()
