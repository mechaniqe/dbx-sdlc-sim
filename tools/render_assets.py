"""Offline orthographic mesh renderer. No runtime 3D dependency.
Assets use the original office's world coordinates and projection.
"""

from pathlib import Path
import numpy as np, math, random, json, base64, io
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import ConvexHull

P = Path(__file__).resolve().parents[1] / 'src'
A = P / 'assets'
A.mkdir(exist_ok=True)
S = 3
light = np.array([-0.5, -0.65, 1.5])
light /= np.linalg.norm(light)
fill = np.array([0.2, 1, 0.7])
fill /= np.linalg.norm(fill)
cam = np.array([1, 1, 0.96])
cam /= np.linalg.norm(cam)


def rgb(s):
    return np.array([int(s[i : i + 2], 16) for i in (0, 2, 4)], float)


class Scene:
    def __init__(self, bounds, origin=(0, 0), scale=S):
        self.b = bounds
        self.origin = origin
        self.s = scale
        self.W = round((bounds[2] - bounds[0]) * scale)
        self.H = round((bounds[3] - bounds[1]) * scale)
        self.bg = Image.new('RGBA', (self.W, self.H))
        self.mesh = []

    def proj(self, v):
        v = np.asarray(v)
        return np.stack(
            (
                (self.origin[0] + 0.86 * (v[..., 0] - v[..., 1]) - self.b[0]) * self.s,
                (self.origin[1] + 0.48 * (v[..., 0] + v[..., 1]) - v[..., 2] - self.b[1]) * self.s,
            ),
            axis=-1,
        )

    def shadow(self, x, y, rx, ry, opacity=90):
        p = self.proj([x, y, 0.05])
        im = Image.new('RGBA', self.bg.size)
        d = ImageDraw.Draw(im)
        d.ellipse(
            (p[0] - rx * self.s, p[1] - ry * self.s, p[0] + rx * self.s, p[1] + ry * self.s),
            fill=(8, 12, 18, opacity),
        )
        self.bg = Image.alpha_composite(self.bg, im.filter(ImageFilter.GaussianBlur(2.2 * self.s)))

    def add(self, v, f, c, norm=None):
        v = np.asarray(v, float)
        f = np.asarray(f, int)
        self.mesh.append((v, f, rgb(c), norm))

    def box(self, x, y, z, w, d, h, c, bevel=0):
        # Chamfered solid: convex hull of clipped corner points.
        if bevel:
            r = min(bevel, w / 3, d / 3, h / 3)
            v = []
            for a in [0, w]:
                for b in [0, d]:
                    for e in [0, h]:
                        for axis in range(3):
                            q = [a, b, e]
                            q[axis] += r if q[axis] == 0 else -r
                            v.append(q)
            v = np.array(v) + [x, y, z]
            hull = ConvexHull(v)
            f = hull.simplices.copy()
            for i, t in enumerate(f):
                if (
                    np.dot(np.cross(v[t[1]] - v[t[0]], v[t[2]] - v[t[0]]), hull.equations[i, :3])
                    < 0
                ):
                    f[i] = t[::-1]
        else:
            v = np.array(
                [
                    [0, 0, 0],
                    [w, 0, 0],
                    [w, d, 0],
                    [0, d, 0],
                    [0, 0, h],
                    [w, 0, h],
                    [w, d, h],
                    [0, d, h],
                ]
            ) + [x, y, z]
            f = [
                [0, 2, 1],
                [0, 3, 2],
                [4, 5, 6],
                [4, 6, 7],
                [0, 1, 5],
                [0, 5, 4],
                [1, 2, 6],
                [1, 6, 5],
                [2, 3, 7],
                [2, 7, 6],
                [3, 0, 4],
                [3, 4, 7],
            ]
        self.add(v, f, c)

    def sphere(self, p, r, c, segments=16, rings=10):
        v = []
        n = []
        f = []
        r = np.asarray(r)
        for i in range(rings + 1):
            t = math.pi * i / rings
            for j in range(segments):
                a = 2 * math.pi * j / segments
                u = np.array([math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)])
                v.append(np.asarray(p) + r * u)
                nn = u / r
                n.append(nn / np.linalg.norm(nn))
        for i in range(rings):
            for j in range(segments):
                a = i * segments + j
                b = i * segments + (j + 1) % segments
                f.extend([[a, b, a + segments], [b, b + segments, a + segments]])
        self.add(v, f, c, np.array(n))

    def rod(self, a, b, r, c, segments=10):
        a = np.asarray(a, float)
        b = np.asarray(b, float)
        axis = b - a
        axis /= np.linalg.norm(axis)
        u = np.cross(axis, [0, 0, 1] if abs(axis[2]) < 0.9 else [1, 0, 0])
        u /= np.linalg.norm(u)
        v = np.cross(axis, u)
        pts = []
        for p in [a, b]:
            for j in range(segments):
                t = 2 * math.pi * j / segments
                pts.append(p + r * (u * math.cos(t) + v * math.sin(t)))
        fs = []
        for j in range(segments):
            k = (j + 1) % segments
            fs.extend([[j, k, j + segments], [k, k + segments, j + segments]])
        for j in range(1, segments - 1):
            fs.extend([[0, j + 1, j], [segments, segments + j, segments + j + 1]])
        self.add(pts, fs, c)

    def render(self, name, grain=0.8):
        arr = np.array(self.bg).astype(float)
        depth = np.full((self.H, self.W), -1e9)
        rng = np.random.default_rng(233)
        for v, fs, col, norm in self.mesh:
            xy = self.proj(v)
            zz = v @ cam
            for f in fs:
                a, b, c = xy[f]
                n = np.cross(v[f[1]] - v[f[0]], v[f[2]] - v[f[0]])
                l = np.linalg.norm(n)
                if l < 1e-8:
                    continue
                n /= l
                # Smooth meshes have explicit normals; winding is irrelevant for visibility.
                if norm is None and n @ cam < -0.001:
                    continue
                lo = np.maximum(np.floor(np.min([a, b, c], axis=0)).astype(int), 0)
                hi = np.minimum(
                    np.ceil(np.max([a, b, c], axis=0)).astype(int), [self.W - 1, self.H - 1]
                )
                if np.any(hi < lo):
                    continue
                X, Y = np.meshgrid(
                    np.arange(lo[0], hi[0] + 1) + 0.5, np.arange(lo[1], hi[1] + 1) + 0.5
                )
                d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
                if abs(d) < 1e-8:
                    continue
                u = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
                v1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
                w = 1 - u - v1
                z = u * zz[f[0]] + v1 * zz[f[1]] + w * zz[f[2]]
                sl = np.s_[lo[1] : hi[1] + 1, lo[0] : hi[0] + 1]
                mask = (u >= -1e-5) & (v1 >= -1e-5) & (w >= -1e-5) & (z >= depth[sl])
                if not mask.any():
                    continue
                ns = np.tile(n, (3, 1)) if norm is None else norm[f]
                sh = 0.54 + 0.48 * np.maximum(0, ns @ light) + 0.15 * np.maximum(0, ns @ fill)
                shade = u * sh[0] + v1 * sh[1] + w * sh[2]
                color = col[None, None, :] * shade[..., None]
                color += np.array([5, 7, 11]) * (1 - np.minimum(shade, 1))[..., None]
                region = arr[sl]
                region[mask, :3] = np.clip(color[mask], 0, 255)
                region[mask, 3] = 255
                depth[sl][mask] = z[mask]
        noise = rng.normal(0, grain, (self.H, self.W, 1))
        arr[:, :, :3] = np.clip(arr[:, :, :3] + noise, 0, 255)
        im = Image.fromarray(arr.astype('uint8'), 'RGBA')
        im.save(A / (name + '.webp'), 'WEBP', quality=91, method=4)
        return im


def room(integrated=False):
    back = -48 if integrated else 0
    s = Scene((-15, -5, 510 if integrated else 465, 345), (200, 72))
    r = random.Random(13)
    s.box(0, back, -9, 290, 235 - back, 9, '6e5543', 1)
    for y in range(back, 0, 10) if integrated else []:
        for x in range(0, 290, 48):
            s.box(
                x + 0.18,
                y + 0.18,
                0,
                min(48, 290 - x) - 0.36,
                min(10, -y) - 0.36,
                0.35,
                '876d52',
                0.12,
            )
    for y in range(0, 235, 10):
        x = 0
        while x < 290:
            w = min(290 - x, r.choice([38, 48, 58, 68]))
            k = r.randint(-9, 9)
            c = ''.join(f'{max(0, min(255, t + k)):02x}' for t in [135, 109, 82])
            s.box(x + 0.18, y + 0.18, 0, w - 0.36, min(10, 235 - y) - 0.36, 0.35, c, 0.12)
            x += w
    # Room shell, trim and window panes
    s.box(0, back, 0.4, 290, 5, 48, '465d70', 0.5)
    s.box(0, back, 0.4, 5, 235 - back, 48, '40576b', 0.5)
    s.box(0, back + 4, 0.5, 290, 1.6, 3, '82949b', 0.2)
    s.box(4, back, 0.5, 1.6, 235 - back, 3, '82949b', 0.2)
    for x in [18, 83, 148, 213]:
        s.box(x, back + 5, 12, 50, 1.8, 29, '94a7ae', 0.5)
        s.box(x + 2, back + 6.8, 14, 46, 0.6, 25, '42647d', 0.2)
        s.box(x + 24, back + 7.4, 14, 1.4, 0.9, 25, '9daeb5', 0.15)
        s.box(x + 2, back + 7.4, 26, 46, 0.9, 1.1, 'a6b8c1', 0.1)
        s.box(x - 1, back + 5, 11, 52, 4, 1.5, 'b0a08a', 0.25)
        # Soft blue pane bands
        s.box(x + 4, back + 7.45, 34, 18, 0.05, 3, '7294a9')
        s.box(x + 27, back + 7.45, 34, 18, 0.05, 3, '7294a9')
    # slim storage cabinets and plant
    s.box(7, 8, 0, 12, 15, 17, '795b42', 0.6)
    s.box(8, 9, 17, 10, 13, 2, 'b5a28a', 0.5)
    s.box(9, 10, 19, 8, 9, 7, 'd1c6ad', 0.8)
    for j in range(8):
        a = j * 2.4
        xx = 13 + math.cos(a) * 3
        yy = 14 + math.sin(a) * 3
        s.rod([13, 14, 24], [xx, yy, 33 + j % 3 * 2], 0.65, '547d55')
        s.sphere([xx, yy, 32 + j % 3 * 2], [2.8, 2.2, 4], '608a5e', 10, 6)
    s.render('room_integrated' if integrated else 'room', 1.2)


def server_room():
    s = Scene((-15, -5, 465, 345), (200, 72))
    r = random.Random(21)
    s.box(0, 0, -9, 290, 235, 9, '45545e', 1)
    for x in range(0, 290, 20):
        for y in range(0, 235, 20):
            k = r.randint(-5, 5)
            c = ''.join(f'{v + k:02x}' for v in [70, 89, 101])
            s.box(
                x + 0.3, y + 0.3, 0, min(20, 290 - x) - 0.6, min(20, 235 - y) - 0.6, 0.45, c, 0.15
            )
    s.box(0, 0, 0.45, 290, 5, 48, '314c61', 0.6)
    s.box(0, 0, 0.45, 5, 235, 48, '314653', 0.6)
    for x in [12, 78, 144, 210]:
        s.box(x, 5, 8, 60, 1.5, 34, '283c4b', 0.5)
        s.box(x + 3, 6.7, 11, 54, 0.3, 28, '476171', 0.3)
        for z in [14, 19, 24, 29, 34]:
            s.box(x + 5, 7, z, 50, 0.4, 0.8, '273c49')
    for y in [14, 126]:
        s.box(6, y, 8, 10, 40, 30, '445c69', 1.1)
        s.box(16, y + 3, 13, 0.6, 34, 19, '253a48', 0.3)
        for q in range(7):
            s.box(16.7, y + 5 + q * 4.2, 16, 0.3, 2, 13, '617a86', 0.1)
    # cool aisle infrastructure and cable raceways
    for y in [22, 108, 129, 215]:
        s.box(21, y, 0.45, 252, 2.6, 1, '273c4b', 0.25)
        s.box(23, y + 0.9, 1.5, 248, 0.6, 0.08, '78a3b3')
    s.render('server_room', 1)


def desk_base(s, role):
    # Shadows and a low-profile carpet mat are separated from floor status overlay.
    s.shadow(22, 30, 25, 13, 90)
    s.shadow(23, 48, 15, 8, 115)
    # powder coated frame, oak desk with beveled edges
    for x in [2, 41]:
        for y in [2, 24]:
            s.box(x, y, 0, 3.1, 3.1, 17, '43515a', 0.35)
    s.box(3, 4, 12, 39, 2, 3, '3e4b52', 0.3)
    s.box(0, 0, 17, 46, 30, 3.8, 'c29b6e', 0.9)
    for j in range(5):
        s.box(1, 3 + j * 5.4, 20.81, 44, 0.16, 0.035, 'a98156')
    # cable grommet, monitor foot, curved case
    s.box(13, 6, 20.8, 10, 8, 1, '74868d', 0.45)
    s.box(16.5, 7, 21.6, 3, 2, 7, '53616a', 0.35)
    s.box(5, 3.8, 25, 23, 3.2, 15, '263844', 0.75)
    s.box(6, 7, 26, 21, 0.35, 12.8, '142b3a', 0.25)
    # glass reflection and thin bezel
    s.box(7, 7.36, 36.8, 12, 0.05, 0.5, '48677a')
    s.box(7, 7.36, 26.7, 19, 0.05, 0.6, '304d60')
    if role in ['dev', 'tech_lead']:
        s.box(31, 5, 20.8, 9, 7, 1, '697b83', 0.3)
        s.box(34, 6, 21, 2.4, 2, 5, '52616b', 0.3)
        s.box(29, 3, 25, 14, 3, 12, '2c3e4b', 0.5)
        s.box(30, 6.03, 26, 12, 0.2, 10, '243f50', 0.2)
    # keyboard with physical keys and mouse
    s.box(8, 15, 20.85, 21, 7, 1, '364550', 0.5)
    for y in range(3):
        for x in range(9):
            s.box(9 + x * 2.05, 15.9 + y * 1.7, 21.85, 1.55, 1.15, 0.24, '74848b', 0.12)
    s.sphere([33, 17, 21.7], [2, 3, 1.1], '4e616c', 12, 6)
    if role in ['pm', 'ba', 'qa']:
        s.box(33, 6, 20.9, 10, 9, 0.7, 'a58c66', 0.25)
        s.box(33.5, 6.5, 21.6, 9, 8, 0.4, 'e4d9c5', 0.1)
        for j in range(4):
            s.box(35, 8 + j * 1.2, 22.02, 5, 0.14, 0.05, '9aa9ad')
    # coffee mug and pen
    s.rod([40, 25, 21], [40, 25, 25], 2, 'c3b8a2', 16)
    s.rod([40, 25, 25.02], [40, 25, 25.15], 1.4, '564235', 16)
    # chair base, wheels, seat, armrests/backrest
    for j in range(5):
        a = j * math.tau / 5
        end = [23 + math.cos(a) * 10, 46 + math.sin(a) * 10, 2]
        s.rod([23, 46, 3], end, 1, '52616a')
        s.sphere(end, [2, 2, 1.5], '26323b', 10, 6)
    s.rod([23, 46, 2], [23, 46, 10], 2, '798a90')
    s.box(13, 36, 9, 20, 20, 4.8, '344854', 1.8)
    s.box(12, 54, 13, 22, 4.6, 21, '3c5360', 1.8)
    s.box(14, 53.2, 16, 18, 1.2, 16, '526b78', 0.8)
    for x in [10, 33]:
        s.box(x, 42, 13, 2.8, 2.8, 7, '607079', 0.35)
        s.box(x, 39, 20, 3.3, 13, 2.5, '334651', 0.7)


def character(s, role, i, pose='working'):
    colors = {
        'pm': '3c8b81',
        'ba': 'b39261',
        'tech_lead': '8275a9',
        'dev': '397eb4',
        'qa': '9b8753',
    }
    skin = ['d9b99b', 'b68b70', 'e2c1a2', '936a51'][i]
    hair = ['443630', '26313b', '724b37', '3f322b'][i]
    # Seated character with rounded forms, legs, hands reaching toward keyboard.
    for x in [18, 28]:
        s.rod([x, 43, 16], [x, 32, 15], 3.2, '35434e')
        s.rod([x, 32, 15], [x, 31, 5], 2.6, '35434e')
        s.sphere([x, 28, 3], [3, 4, 2], '25313b', 12, 7)
    lean = 0 if pose == 'working' else 3.5 if pose == 'idle' else 1.5
    s.sphere([23, 43 + lean, 23], [9, 6.4, 11], colors[role])
    s.rod([23, 42 + lean, 30], [23, 42 + lean, 35], 2.7, skin)
    for x, sign in [(15, -1), (31, 1)]:
        shoulder = [x, 42 + lean, 27]
        elbow = [x + sign * 1.8, 35 if pose == 'working' else 44, 23 if pose == 'working' else 20]
        hand = (
            [x + sign * 1.1, 23, 23]
            if pose == 'working'
            else [x, 34, 20]
            if pose == 'idle' or sign < 0
            else [28, 40 + lean, 35]
        )
        s.sphere(shoulder, [3.7, 3.8, 4.3], colors[role], 12, 8)
        s.rod(shoulder, elbow, 2.6, colors[role])
        s.rod(elbow, hand, 2.1, skin)
        s.sphere(hand, [2.6, 2.7, 1.8], skin, 12, 7)
    s.sphere([23, 41 + lean, 38], [7.1, 6.3, 8], skin)
    s.sphere([23, 42.4 + lean, 41.1], [7.4, 6.6, 5.7], hair)
    # back of hair, ears, distinctive silhouettes
    s.sphere([23, 46.2 + lean, 37.7], [6.7, 2.5, 5.3], hair)
    for x in [16, 30]:
        s.sphere([x, 40 + lean, 37], [1.5, 1.7, 2.3], skin, 10, 6)
    if i == 2:
        s.sphere([23, 47 + lean, 41], [4.5, 3.4, 4.8], hair, 12, 8)
    if i == 3:
        s.sphere([23, 43 + lean, 44], [4.8, 5.2, 2.7], hair, 12, 8)
    if role in ['tech_lead', 'qa']:
        for x in [16, 30]:
            s.rod([x, 39 + lean, 38], [x, 44 + lean, 38], 0.45, '25313a')


def rack():
    s = Scene((0, 0, 88, 78), (40, 52), 4)
    s.shadow(0, 0, 31, 12, 110)
    s.box(-15, -12, -4, 32, 27, 4, '354652', 0.7)
    s.box(-14, -11, 0, 30, 25, 43, '334b5c', 1.5)
    s.box(-12, 14, 2, 26, 1, 39, '172936', 0.6)
    s.box(-12, 15, 3, 26, 0.8, 37, '243b49', 0.3)
    for j in range(7):
        z = 5 + j * 5
        s.box(-11, 15.8, z, 24, 1.1, 3.8, '445c6b', 0.3)
        s.box(-9, 17, z + 0.8, 12, 0.3, 1.8, '172732', 0.2)
        for k in range(4):
            s.box(-8 + k * 2.6, 17.35, z + 1.1, 1.7, 0.1, 1.1, '536c77')
        s.box(8, 17, z + 1.1, 2, 0.3, 1.2, '91aab4', 0.15)
    for j in range(7):
        s.box(16.05, -8 + j * 3.1, 5, 0.15, 1.3, 32, '203541', 0.1)
    s.box(-14, -11, 43, 30, 25, 2, '536d7d', 0.6)
    s.render('rack')


def render_pose(job):
    role, i, pose = job
    s = Scene((-63, -55, 48, 78))
    desk_base(s, role)
    character(s, role, i, pose)
    s.render(f'desk_{role}_{i}_{pose}')


def write_manifest():
    manifest = {
        p.stem: 'data:image/webp;base64,' + base64.b64encode(p.read_bytes()).decode()
        for p in sorted(A.glob('*.webp'))
    }
    (P / 'assets.js').write_text(
        'export const OFFICE_ASSETS=' + json.dumps(manifest, separators=(',', ':')) + ';\n',
        encoding='utf-8',
        newline='\n',
    )
    print('Rendered', len(manifest), 'assets')


if __name__ == '__main__':
    import sys

    if '--manifest-only' in sys.argv:  # rebuild src/assets.js from the committed sprites
        write_manifest()
        sys.exit(0)
    if '--poses-only' in sys.argv:
        from concurrent.futures import ProcessPoolExecutor

        with ProcessPoolExecutor(max_workers=4) as pool:
            list(
                pool.map(
                    render_pose,
                    [
                        (r, i, p)
                        for r in ['pm', 'ba', 'tech_lead', 'dev', 'qa']
                        for i in range(4)
                        for p in ['idle', 'blocked']
                    ],
                )
            )
        write_manifest()
        sys.exit(0)
    room()
    server_room()
    rack()
    bounds = (-63, -55, 48, 78)
    for role in ['vacant', 'pm', 'ba', 'tech_lead', 'dev', 'qa']:
        for i in range(1 if role == 'vacant' else 4):
            s = Scene(bounds)
            desk_base(s, role)
            if role != 'vacant':
                character(s, role, i)
            s.render(f'desk_{role}_{i}')
            if role != 'vacant':
                for pose in ['idle', 'blocked']:
                    render_pose((role, i, pose))
    write_manifest()
