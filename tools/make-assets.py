# Tạo ảnh/icon từ ảnh người dùng gửi:  python3 -I tools/make-assets.py <icon.png> <installer-art.png>
import sys, cv2, numpy as np
from PIL import Image, ImageDraw
icon_p, art_p = sys.argv[1], sys.argv[2]
B = 'build/'; U = 'launcher/ui/img/'
# ---- ICON (HY) : xoá dấu ✦ watermark ở góc dưới phải ----
ic = Image.open(icon_p).convert('RGB'); a = np.array(ic)
m = np.zeros(a.shape[:2], np.uint8); m[850:960, 850:960] = 255
a[(m > 0) & (a.sum(2) < 600)] = (0, 0, 0)          # nền đen
a[(m > 0) & (a.max(2) < 200) & (a.min(2) > 40)] = (0, 0, 0)  # sao xám
ic = Image.fromarray(a); ic.resize((512, 512), Image.LANCZOS).save(B + 'icon.png')
ic.save(B + 'icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
ic.resize((256, 256), Image.LANCZOS).save(U + 'hy.png')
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
Image.open(B + 'bg-psy.png').convert('RGB').save(U + 'bg-psy.webp', quality=92)
Image.open(B + 'bg-psy.png').convert('RGB').save(B + 'setup-bg.webp', quality=92)
# ---- icon app P_SY: mặt cáo ----
f = Image.open(B + 'bg-psy.png').convert('RGB').crop((630, 234, 1030, 634)).resize((256, 256), Image.LANCZOS); f.save(U + 'psy.png')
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
