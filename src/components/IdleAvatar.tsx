import { useMemo } from 'react';
import { AVATAR_CANVAS, BASE_AVATAR_PATH, BASE_LAYER_ORDER, buildAvatarLayers, storagePublicUrl } from '../../shared/avatar';
import { CATALOG, SLOTS, colorFamiliesOf } from '../../shared/catalog';
import { emptyOutfit } from '../../shared/outfit';
import type { AvatarLayer } from '../../shared/avatar';
import type { Item, OutfitItems } from '../../shared/types';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) ?? '';
const BASE_URL = storagePublicUrl(SUPABASE_URL, BASE_AVATAR_PATH);

// 기본 아바타의 눈 위치 (512×800 캔버스 기준 픽셀) — 깜빡임 덮개를 이 위치에 그린다
const EYES = [
  { cx: 240.5, cy: 296, w: 24, h: 24 },
  { cx: 322, cy: 296, w: 23, h: 23 },
];
const pct = (v: number, total: number) => `${(v / total) * 100}%`;

/**
 * 게임 대기 화면처럼 숨 쉬듯 살짝 움직이는 아바타 (로그인 화면용).
 * 로그인 전이라 DB를 읽을 수 없으므로 코드 카탈로그와 공개 스토리지 주소로 레이어를 만든다.
 * 움직임: 발끝을 기준으로 아주 작게 늘었다 줄기(숨쉬기) + 좌우로 살짝 기울기 + 가끔 눈 깜빡임.
 * 동작 줄이기 설정을 켠 사용자에게는 멈춘 그림으로 보인다 (styles.css의 prefers-reduced-motion).
 */
export function IdleAvatar({ wear }: { wear: Partial<OutfitItems> }) {
  const layers = useMemo(() => {
    const items: OutfitItems = { ...emptyOutfit(), ...wear };
    const byId = new Map<string, Item>();
    for (const s of SLOTS) {
      const c = CATALOG.find((x) => x.id === items[s]);
      if (!c) continue;
      byId.set(c.id, {
        ...c,
        color_families: colorFamiliesOf(c.colors),
        image_url: null,
        layer_url: storagePublicUrl(SUPABASE_URL, `items/${c.id}.png`),
      } as Item);
    }
    const r = buildAvatarLayers(items, byId, BASE_URL);
    return r.ok ? r.layers : [{ id: 'base', url: BASE_URL, order: BASE_LAYER_ORDER }];
  }, [wear]);

  return (
    <div aria-hidden style={{ aspectRatio: `${AVATAR_CANVAS.width} / ${AVATAR_CANVAS.height}`, position: 'relative' }}>
      <IdleLayers layers={layers} />
    </div>
  );
}

/**
 * 레이어를 겹쳐 그리면서 숨쉬기·흔들림·눈 깜빡임을 준다. 부모 상자를 가득 채운다 (로그인 캐릭터, 홈 "지금 입은 코디").
 * 눈꺼풀은 기본 아바타(10) 바로 위(11)에 그려서, 머리 장식 같은 위 레이어가 있으면 자연스럽게 가려진다.
 */
export function IdleLayers({ layers }: { layers: AvatarLayer[] }) {
  return (
    <div className="idle">
      <div className="idle__body">
        {layers.map((l) => (
          <img key={l.id} src={l.url} alt="" draggable={false} style={{ zIndex: l.order }} />
        ))}
        {EYES.map((e, i) => (
          <span
            key={i}
            className="idle__lid"
            style={{
              left: pct(e.cx - e.w / 2, AVATAR_CANVAS.width),
              top: pct(e.cy - e.h / 2, AVATAR_CANVAS.height),
              width: pct(e.w, AVATAR_CANVAS.width),
              height: pct(e.h, AVATAR_CANVAS.height),
            }}
          />
        ))}
      </div>
    </div>
  );
}

