# 착용 레이어 가장자리에 남은 배경 찌꺼기(흰 점선 테두리 등)를 지운다.
# 사용: python3 scripts/clean-halo.py  (assets/wearable_v1/wearable/*.png를 제자리에서 고친다)
#
# 1) 흰 테두리: 밝고 채도 낮은 픽셀 덩어리 중, 모든 픽셀이 투명 영역에서 2.5px 이내인 것(= 얇은 테두리)만 지운다.
#    흰 옷(T03·T06 몸판, R02 가방 등)은 덩어리 안쪽이 깊어서 남는다.
# 2) 배경색 테두리: 흰 계열이 아닌 일부 옷(BG_RIM_ITEMS)은 가장자리의 배경색 픽셀도 지운다.
# 3) 지운 자리가 옷 안쪽에 갇힌 구멍이 되면(팔 윤곽선 자국) 주변 옷 색으로 메운다.
# 4) 정리 후 남은 아주 작은 조각을 지운다. 바뀌는 픽셀이 없을 때까지 반복한다.
# 5) 조합 전용 레이어(A01__D01)는 정리한 A01에서 다시 만든다.
import glob, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

DIR = os.path.join(os.path.dirname(__file__), '..', 'assets', 'wearable_v1', 'wearable')
BGC = np.array([253, 247, 239.0])  # 캡처 화면 배경색
BG_RIM_ITEMS = {'B01', 'B03', 'B04', 'B07', 'B08', 'D05'}


def halo_mask(a, light_lum=170, sat_max=80, near=2.5):
    al = a[..., 3] > 0
    rgb = a[..., :3].astype(float)
    light = al & (rgb.mean(-1) > light_lum) & ((rgb.max(-1) - rgb.min(-1)) < sat_max)
    lab, n = ndi.label(light, np.ones((3, 3)))
    if n == 0:
        return np.zeros_like(al)
    idx = np.arange(1, n + 1)
    depth = ndi.maximum(ndi.distance_transform_edt(al), lab, idx)
    return np.isin(lab, idx[depth <= near])


def clean_once(item_id, orig):
    a = orig.copy()
    a[halo_mask(a), 3] = 0
    if item_id in BG_RIM_ITEMS:
        al = a[..., 3] > 0
        dist = ndi.distance_transform_edt(al)
        near = al & (np.abs(a[..., :3].astype(float) - BGC).max(-1) < 14)
        lab, n = ndi.label(near, np.ones((3, 3)))
        if n:
            idx = np.arange(1, n + 1)
            ok = (ndi.minimum(dist, lab, idx) <= 2) & (ndi.sum(near, lab, idx) < 600)
            a[np.isin(lab, idx[ok]), 3] = 0
    al = a[..., 3] > 0
    holes = ndi.binary_fill_holes(al) & ~al & (orig[..., 3] > 0)
    if holes.any():
        _, (iy, ix) = ndi.distance_transform_edt(~al, return_indices=True)
        a[holes] = a[iy[holes], ix[holes]]
    al = a[..., 3] > 0
    lab, n = ndi.label(al, np.ones((3, 3)))
    if n:
        sz = ndi.sum(al, lab, np.arange(1, n + 1))
        a[np.isin(lab, [i + 1 for i, s in enumerate(sz) if s < 12]), 3] = 0
    return a


def clean(item_id, a):
    for _ in range(4):
        b = clean_once(item_id, a)
        if ((a[..., 3] > 0) == (b[..., 3] > 0)).all():
            return b
        a = b
    return a


if __name__ == '__main__':
    for f in sorted(glob.glob(os.path.join(DIR, '*.png'))):
        item_id = os.path.basename(f)[:-4]
        if '__' in item_id:
            continue
        a = np.array(Image.open(f).convert('RGBA'))
        b = clean(item_id, a)
        changed = int(((a[..., 3] > 0) != (b[..., 3] > 0)).sum())
        if changed:
            Image.fromarray(b).save(f)
            print(f'{item_id}: {changed}px 정리')
    v = np.array(Image.open(os.path.join(DIR, 'A01.png')).convert('RGBA'))
    yy, xx = np.mgrid[0:v.shape[0], 0:v.shape[1]]
    v[(xx < 234) & (yy >= 490), 3] = 0  # D01 코트 소매 안쪽으로 가려지는 부분
    Image.fromarray(v).save(os.path.join(DIR, 'A01__D01.png'))
