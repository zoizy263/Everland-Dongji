"""Figma 원본 이미지(assets/figma/)에서 웹용 이미지(public/images/)를 만든다.

실행: python3 -I scripts/assets/prepare_images.py   (Pillow, numpy 필요)

- 새 이미지를 생성하지 않는다. 사용자가 Figma에 넣은 원본을 자르고, 색을 맞추고, 압축할 뿐이다.
- Figma 프레임은 같은 원본에 이미지 보정(노출, 채도)을 다르게 걸어 쓴다.
  보정 값은 Figma API로 받을 수 없어서, 프레임 렌더(assets/figma/frames/)와 원본을 비교해
  덮개가 없는 영역에서 색 변환 행렬(3x4)을 최소제곱으로 맞추고 이미지에 미리 굽는다.
  (실행 중 CSS filter를 쓰지 않는 이유: 패럴랙스로 움직이는 큰 이미지에 filter를 걸면 매번 다시 그릴 수 있다.)
- Ch01 전경 레이어(사용자 요청, 2026-12-09): 같은 원화의 아래쪽(물, 연잎, 기차)을 부드러운 알파 마스크로
  떼어 낸 투명 PNG/WebP. 새로 그린 것이 아니라 원화의 픽셀을 그대로 쓴다.
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets" / "figma"
FR = SRC / "frames"
OUT = ROOT / "public" / "images"
OUT.mkdir(parents=True, exist_ok=True)


def arr(im):
    return np.asarray(im.convert("RGB"), dtype=np.float64)


def fit_matrix(raw_region, exp_region):
    """exp ≈ [r g b 1] @ M  (M: 4x3)"""
    x = raw_region.reshape(-1, 3)
    y = exp_region.reshape(-1, 3)
    X = np.hstack([x, np.ones((len(x), 1))])
    M, *_ = np.linalg.lstsq(X, y, rcond=None)
    return M


def apply_matrix(im, M):
    a = arr(im)
    h, w, _ = a.shape
    X = np.hstack([a.reshape(-1, 3), np.ones((h * w, 1))])
    out = np.clip(X @ M, 0, 255).reshape(h, w, 3).astype(np.uint8)
    return Image.fromarray(out, "RGB")


def save(im, name, widths, quality=82):
    for w in widths:
        if w > im.width:
            continue
        r = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        r.save(OUT / f"{name}-{w}.webp", "WEBP", quality=quality, method=6)
    print(name, im.size, widths)


# ---------- 1. 밤의 에버랜드 파노라마 (Figma 1:7, 프레임 1·2·3) ----------
pano = Image.open(SRC / "everland-night-panorama.png").convert("RGB")  # 2228x705
# 프레임 1에서는 3409x1079로 확대되어 왼쪽 정렬(x=0)되어 있다.
SCALE_W, SCALE_H = 3409, 1079
big = pano.resize((SCALE_W, SCALE_H), Image.LANCZOS)

f1 = Image.open(FR / "frame-1.png").convert("RGB")
# 상단 그라디언트(7:2)와 워드마크(1:11)를 피한 띠: 프레임 y 420..630 = 이미지 y 399..609
M1 = fit_matrix(arr(big)[399:609, 0:1920], arr(f1)[420:630, 0:1920])
ch01 = apply_matrix(pano, M1)
save(ch01, "ch01-panorama", [2228, 1440, 960])

# Q6 전경 레이어: 원화 아래 26%(물, 연잎, 기차). 위로 9%에 걸쳐 부드럽게 사라진다.
h = ch01.height
a = np.zeros((h, ch01.width), dtype=np.float64)
y = np.arange(h)[:, None] / h
solid, fade = 0.74, 0.09
a[:] = np.clip((y - (solid - fade)) / fade, 0, 1)
fg = ch01.copy()
fg.putalpha(Image.fromarray((a * 255).astype(np.uint8), "L"))
fg = fg.crop((0, int(h * (solid - fade)), ch01.width, h))
save(fg, "ch01-foreground", [2228, 1440, 960], quality=80)
print("foreground top offset ratio", solid - fade)

# 프레임 3: 같은 원화의 오른쪽(x=1908 이후)을 1496px 폭에 채도를 낮춰 사용
f3 = Image.open(FR / "frame-3.png").convert("RGB")
M3 = fit_matrix(arr(big)[0:1079, 1908:1908 + 500], arr(f3)[1:1080, 0:500])
x0 = round(1908 / SCALE_W * pano.width)
gate = apply_matrix(pano.crop((x0, 0, pano.width, pano.height)), M3)
save(gate, "ch03-gate", [gate.width, 960])

# ---------- 2. 자개빛 놀이공원과 보석나무 (Figma 17:3, 프레임 5) ----------
park = Image.open(SRC / "jagae-park-jewel-tree.png").convert("RGB")  # 2172x724
f5 = Image.open(FR / "frame-5.png").convert("RGB")
s5 = 983 / park.height
pbig = park.resize((round(park.width * s5), 983), Image.LANCZOS)
ox = 180
# 프레임 5에는 블러 처리된 검은 타원 4개(28:23 등, 675x380, stdDeviation 82.2)가 덮여 있다.
# 타원은 페이지에서 별도 레이어로 그리므로, 그 영향을 빼고 이미지 보정만 맞춘다.
from PIL import ImageDraw, ImageFilter

keep = np.ones((983, 1920))
for (ex, ey) in [(95, 511), (1210, 575), (1305, 83), (654, 302)]:
    m = Image.new("L", (1920, 983), 0)
    ImageDraw.Draw(m).ellipse((ex, ey, ex + 675, ey + 380), fill=255)
    keep *= 1 - np.asarray(m.filter(ImageFilter.GaussianBlur(82.2)), dtype=np.float64) / 255
pr = arr(pbig)[:, ox:ox + 1920]
idx = np.random.default_rng(0).choice(983 * 1920, 200000, replace=False)
k = keep.reshape(-1)[idx][:, None]
X = np.hstack([pr.reshape(-1, 3)[idx] * k, k])
M5, *_ = np.linalg.lstsq(X, arr(f5).reshape(-1, 3)[idx], rcond=None)
# 2026-12-16: ch03-park-dark(호랑이 2D 정화용)는 3D 체험으로 바뀌어 더 이상 만들지 않는다.
save(park, "ch03-park-bright", [2172, 1440, 960])  # 어둠이 걷힌 뒤 드러나는 원래 색

# ---------- 3. 자개 매직트리 (Figma 16:62, 프레임 8) ----------
tree = Image.open(SRC / "jagae-magic-tree.png").convert("RGB")  # 1672x941
save(tree, "ch05-magic-tree", [1672, 1280, 960])

# ---------- 4. 로고 (Figma 8:5): 프레임 1에서 흰색으로 쓰인다 ----------
logo = Image.open(SRC / "everland-logo.png").convert("RGBA")
la = np.asarray(logo, dtype=np.uint8).copy()
white = la.copy()
white[..., :3] = 255
Image.fromarray(white, "RGBA").save(OUT / "everland-logo-white.png", optimize=True)
logo.save(OUT / "everland-logo-color.png", optimize=True)
print("logo", logo.size)

for name, M in (("M1", M1), ("M3", M3), ("M5", M5)):
    print(name, np.round(M, 3).tolist())
