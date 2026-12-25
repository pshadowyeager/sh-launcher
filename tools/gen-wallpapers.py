# Vẽ các nền dựng sẵn:  python3 tools/gen-wallpapers.py   (cần numpy + Pillow)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
W, H = 1120, 525; U = 'launcher/ui/img/'
yy, xx = np.mgrid[0:H, 0:W].astype(float); rng = np.random.default_rng(7)
def vgrad(stops):
    ys = [s[0] * H for s in stops]; return np.stack([np.interp(yy, ys, [s[1][k] for s in stops]) for k in range(3)], -1)
def blend(img, mask, col):
    m = np.clip(mask, 0, 1)[..., None]; return img * (1 - m) + np.array(col, float) * m
def stars(img, n, top=1.0):
    for _ in range(n):
        x, y = rng.integers(2, W - 2), rng.integers(2, max(3, int(H * top))); a = rng.uniform(.3, 1)
        img[y, x] = img[y, x] * (1 - a) + 255 * a
    return img
def save(name, img):
    Image.fromarray(np.clip(img + rng.uniform(-1.3, 1.3, img.shape), 0, 255).astype(np.uint8)).save(U + name, quality=90)
def ridge(base, amp, seed):
    r = np.random.default_rng(seed); y = np.zeros(W)
    for f, a in [(1.3, 1), (3.1, .45), (7.7, .18), (19, .06)]: y += a * np.sin(np.arange(W) / W * 6.283 * f + r.uniform(0, 6))
    return base * H + y * amp
# cực quang
g = stars(vgrad([(0, (4, 8, 26)), (1, (10, 26, 44))]), 420)
for cy, amp, f, col, s in [(150, 55, 1.4, (60, 255, 170), 60), (215, 40, 2.3, (90, 170, 255), 46), (115, 30, 3.1, (170, 100, 255), 38)]:
    c = cy + amp * np.sin(xx / W * 6.283 * f + cy) + 14 * np.sin(xx / 47 + cy); d = yy - c
    band = np.where(d < 0, np.exp(-(d / (s * 2.2)) ** 2), np.exp(-(d / (s * .45)) ** 2)) * (.62 + .25 * np.sin(xx / 13 + np.sin(xx / 61) * 4))
    g = blend(g, band * .8, col)
g = blend(g, (yy > ridge(.84, 26, 3)) * 1.0, (3, 8, 16)); save('wp-aurora.webp', g)
# hoàng hôn trên núi
g = vgrad([(0, (30, 16, 66)), (.45, (150, 52, 110)), (.72, (250, 128, 86)), (1, (255, 190, 120))]); g = stars(g, 110, .3)
d = np.hypot(xx - 760, yy - 290); g = blend(g, np.exp(-(d / 190) ** 2) * .7, (255, 190, 130)); g = blend(g, np.clip(84 - d, 0, 1), (255, 236, 190))
for base, amp, seed, col in [(.66, 42, 11, (132, 56, 104)), (.76, 36, 23, (86, 34, 84)), (.87, 28, 41, (40, 16, 52))]: g = blend(g, (yy > ridge(base, amp, seed)) * 1.0, col)
save('wp-sunset.webp', g)
# đáy đại dương
g = vgrad([(0, (20, 140, 170)), (.4, (8, 70, 120)), (1, (3, 14, 40))])
for x0, w, s in [(150, 40, .5), (360, 70, .2), (640, 34, .4), (820, 90, .28), (1010, 30, .35)]:
    ray = np.exp(-((xx - x0 - yy * s) / (w * (1 + yy / H))) ** 2) * (1 - yy / H) ** 1.3; g = blend(g, ray * .38, (170, 245, 255))
g = blend(g, (yy > ridge(.9, 18, 5)) * 1.0, (2, 10, 26)); save('wp-ocean.webp', g)
# thành phố đêm
g = stars(vgrad([(0, (8, 6, 28)), (.6, (44, 20, 74)), (1, (110, 40, 100))]), 200, .45)
d = np.hypot(xx - 880, yy - 120); g = blend(g, np.exp(-(d / 110) ** 2) * .45, (190, 170, 255)); g = blend(g, np.clip(46 - d, 0, 1), (240, 236, 255))
im = Image.fromarray(g.astype(np.uint8)); dr = ImageDraw.Draw(im)
for layer, col, hmin, hmax in [(0, (44, 24, 70), 130, 270), (1, (15, 10, 32), 60, 190)]:
    x = 0
    while x < W:
        bw, bh = int(rng.integers(36, 96)), int(rng.integers(hmin, hmax)); dr.rectangle([x, H - bh, x + bw, H], fill=col)
        for wx in range(x + 7, x + bw - 7, 12):
            for wy in range(H - bh + 10, H - 8, 16):
                if rng.random() < (.16 if layer == 0 else .26): dr.rectangle([wx, wy, wx + 4, wy + 6], fill=[(255, 214, 130), (120, 220, 255), (255, 120, 200)][int(rng.integers(0, 3))] if layer else (150, 110, 160))
        x += bw + int(rng.integers(2, 10))
save('wp-city.webp', np.array(im, float))
Image.open('build/bg-psy.png').convert('RGB').crop((0, 0, 1344, 630)).resize((W, H), Image.LANCZOS).save(U + 'wp-fox.webp', quality=92)
print('ok')
