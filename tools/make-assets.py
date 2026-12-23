# Tạo ảnh/icon từ ảnh người dùng gửi:  python3 -I tools/make-assets.py <logo.png> <tranh-bo-cai.png> <tranh-nen-gamesh.png> <anh-chup-web-shadow.png>
import sys, cv2, numpy as np
from PIL import Image, ImageDraw
icon_p, art_p = sys.argv[1], sys.argv[2]
B = 'build/'; U = 'launcher/ui/img/'
# ---- LOGO HY (xoá dấu ✦ ở góc dưới phải) ----
im = cv2.imread(icon_p); box = im[870:945, 865:945]; hsv = cv2.cvtColor(box, cv2.COLOR_BGR2HSV)
mk = np.zeros(im.shape[:2], np.uint8); mk[870:945, 865:945] = cv2.dilate(((hsv[..., 1] < 90) & (hsv[..., 2] > 60)).astype(np.uint8) * 255, np.ones((5, 5), np.uint8), iterations=2)
ic = Image.fromarray(cv2.cvtColor(cv2.inpaint(im, mk, 7, cv2.INPAINT_TELEA), cv2.COLOR_BGR2RGB))
ic.resize((512, 512), Image.LANCZOS).save(B + 'icon.png')
ic.save(B + 'icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
ic.resize((256, 256), Image.LANCZOS).save(U + 'hy.png'); ic.resize((512, 512), Image.LANCZOS).save('setup/ui/icon.png')
# ---- nền Gamesh: tranh vũ trụ (cắt viền đen, giữ chữ ký hoạ sĩ) ----
if len(sys.argv) > 3:
    Image.open(sys.argv[3]).convert('RGB').crop((0, 72, 1200, 573)).save(U + 'bg-gamesh.webp', quality=93)
# ---- web Shadow Yeager: avatar tròn lấy từ ảnh chụp trang + nền tím/hồng ----
if len(sys.argv) > 4:
    av = Image.open(sys.argv[4]).convert('RGB').crop((607, 71, 746, 210)).resize((440, 440), Image.LANCZOS)
    mm = Image.new('L', (1760, 1760), 0); ImageDraw.Draw(mm).ellipse((6, 6, 1754, 1754), fill=255)
    av = av.convert('RGBA'); av.putalpha(mm.resize((440, 440), Image.LANCZOS)); av.save(U + 'shadow-avatar.png'); av.resize((256, 256), Image.LANCZOS).save(U + 'psy.png')
    yy, xx = np.mgrid[0:630, 0:1120].astype(float)
    g = np.zeros((630, 1120, 3)) + np.array([10, 12, 33.])
    for cx, cy, r, col in [(120, 200, 620, (66, 34, 118)), (1120, 560, 600, (112, 46, 90)), (850, 250, 330, (52, 30, 100))]:
        t = np.clip(1 - np.hypot(xx - cx, yy - cy) / r, 0, 1)[..., None] ** 1.3; g = g * (1 - t) + np.array(col, float) * t
    g += np.random.default_rng(1).uniform(-1.2, 1.2, g.shape)
    Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).save(U + 'bg-shadow.webp', quality=92)
# ---- NỀN P_SY / BỘ CÀI : xoá thanh tiến trình + chữ + sao watermark trong ảnh phác thảo ----
art = cv2.imread(art_p); H, W = art.shape[:2]
# 1) sao watermark (xám, ít bão hoà) quanh (1225,632)
x0, y0, x1, y1 = 1190, 600, 1262, 660
roi = art[y0:y1, x0:x1].astype(int); hsv = cv2.cvtColor(art[y0:y1, x0:x1], cv2.COLOR_BGR2HSV)
mask = ((hsv[..., 1] < 60) & (hsv[..., 2] > 70) & (hsv[..., 2] < 200)).astype(np.uint8) * 255
mask = cv2.dilate(mask, np.ones((5, 5), np.uint8), iterations=2)
full = np.zeros((H, W), np.uint8); full[y0:y1, x0:x1] = mask
art = cv2.inpaint(art, full, 6, cv2.INPAINT_TELEA)
art[604:634,1203:1248]=art[604:634,1280:1325]
# 2) thanh dưới: phủ nền phẳng (giữ lại 2 bàn chân con cáo đè lên viền)
BAR = (8, 6, 25)  # BGR
art[634:, :] = BAR
src = cv2.imread(art_p)
art[634:652, 615:1025] = src[634:652, 615:1025]
# xoá dấu sao còn sót ở vùng thanh
art[634:652, 1190:1262] = BAR
cv2.imwrite(B + 'bg-psy.png', art)
Image.open(B + 'bg-psy.png').convert('RGB').save(B + 'setup-bg.webp', quality=92)
# ---- ảnh chờ khi bộ cài tự giải nén (cùng cỡ 960x540 với cửa sổ cài) ----
from PIL import ImageFont
sp = Image.open(B + 'bg-psy.png').convert('RGB').resize((960, 540), Image.LANCZOS); d = ImageDraw.Draw(sp)
def font(sz):
    for f in ['C:/Windows/Fonts/segoeuib.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        try: return ImageFont.truetype(f, sz)
        except OSError: pass
    return ImageFont.load_default()
d.text((480, 472), 'Đang giải nén, vui lòng đợi…', font=font(24), fill=(255, 255, 255), anchor='mm')
d.text((480, 508), 'Có thể mất 1–3 phút. Đừng mở file thêm lần nữa.', font=font(15), fill=(200, 170, 170), anchor='mm')
sp.save(B + 'splash.bmp')
print('ok')
