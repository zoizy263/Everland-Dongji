"""최종 자료(2026-12-16) 가공: 사용자 원화를 자르거나 배경만 떼어 낸다. 새 이미지를 만들지 않는다.
실행: python3 -I scripts/assets/prepare_final_assets.py
- 오너먼트 5종: 테두리와 이어진 흰 배경과 끈 고리 안쪽 흰색만 투명하게(몸통의 밝은 색은 보존), 가장자리 부드럽게
- Figma 새 레이어: 문양 질감(배경질감2), 단계 아이콘 2종
"""
import os
from collections import deque
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'images', 'final')
os.makedirs(OUT, exist_ok=True)


def cut_white(path, tol=18):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    px = im.load()
    bg = bytearray(w * h)
    q = deque()
    for x in range(w):
        q.append((x, 0)); q.append((x, h - 1))
    for y in range(h):
        q.append((0, y)); q.append((w - 1, y))
    while q:
        x, y = q.popleft()
        i = y * w + x
        if bg[i]:
            continue
        r, g, b = px[x, y]
        if min(r, g, b) < 255 - tol:
            continue
        bg[i] = 1
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    mask = Image.frombytes('L', (w, h), bytes(0 if v else 255 for v in bg))
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    # 끈 고리 안쪽처럼 테두리와 이어지지 않은 흰 배경: 윗부분(고리 높이)에서만 순백을 지운다
    top = int(h * 0.14)
    mp = mask.load()
    for y in range(top):
        for x in range(w):
            r, g, b = px[x, y]
            if min(r, g, b) >= 222 and max(r, g, b) - min(r, g, b) < 22:
                mp[x, y] = 0
    mask = mask.filter(ImageFilter.GaussianBlur(0.6))
    rgba = im.convert('RGBA')
    rgba.putalpha(mask)
    return rgba.crop(mask.getbbox())


for n in range(1, 6):
    src = os.path.join(ROOT, 'assets', f'오너먼트 디자인{n}.png')
    orn = cut_white(src)
    for width in (160, 320):
        h = round(orn.height * width / orn.width)
        orn.resize((width, h), Image.LANCZOS).save(os.path.join(OUT, f'ornament-{n}-{width}.webp'), quality=88, method=6)
    print('ornament', n, orn.size)

V2 = os.path.join(ROOT, 'assets', 'figma', 'v2')
Image.open(os.path.join(V2, 'pattern-texture.png')).save(os.path.join(OUT, 'pattern-texture.webp'), quality=82, method=6)
Image.open(os.path.join(V2, 'input-texture.png')).convert('RGBA').rotate(90, expand=True).save(os.path.join(OUT, 'input-texture-landscape.webp'), quality=82, method=6)  # Figma 37:15는 -90° 회전
for name in ('input-step-current', 'input-step-small'):
    im = Image.open(os.path.join(V2, f'{name}@orig.png')).convert('RGBA')
    im.save(os.path.join(OUT, f'{name}.webp'), quality=92, method=6)
print('done')

# 매직트리 아래 문양(57:19: 세로 뒤집기 후 90° 시계 방향, 57:21: 90° 시계 방향)
tex = Image.open(os.path.join(V2, 'pattern-texture.png')).convert('RGBA')
tex.transpose(Image.FLIP_TOP_BOTTOM).rotate(-90, expand=True).save(os.path.join(OUT, 'tree-pattern-left.webp'), quality=82, method=6)
tex.rotate(-90, expand=True).save(os.path.join(OUT, 'tree-pattern-right.webp'), quality=82, method=6)
