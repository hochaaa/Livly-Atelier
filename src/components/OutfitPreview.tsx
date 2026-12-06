import { useMemo } from 'react';
import { AVATAR_CANVAS, BASE_AVATAR_PATH, BASE_LAYER_ORDER, buildAvatarLayers, storagePublicUrl, type AvatarLayer } from '../../shared/avatar';
import { SLOTS } from '../../shared/catalog';
import type { Item, OutfitItems } from '../../shared/types';
import { IdleLayers } from './IdleAvatar';
import { ItemThumb } from './ItemThumb';
import { OutfitBoard } from './OutfitBoard';

const BASE_URL = storagePublicUrl((import.meta.env.VITE_SUPABASE_URL as string) ?? '', BASE_AVATAR_PATH);

/**
 * 코디 미리보기 (문서 6-6)
 * - 모든 아이템에 착용 레이어가 있으면: 아바타 합성 이미지 + 구성 아이템 격자를 함께 표시
 * - 착용 레이어가 없는 아이템이나 부적절한 조합이면: 기존 썸네일 격자만 표시
 */
export function OutfitPreview({
  items,
  itemsById,
  ownedIds,
  variant = 'full',
  idle = false,
}: {
  items: OutfitItems;
  itemsById: Map<string, Item>;
  ownedIds?: Set<string>;
  /** full: 아바타 | 격자 나란히 (저장 코디 상세), card: 아바타 + 작은 아이템 줄 (지금 입은 코디·추천 결과·저장 목록 카드) */
  variant?: 'full' | 'card';
  /** 숨쉬기·흔들림·눈 깜빡임 움직임 (홈 "지금 입은 코디") */
  idle?: boolean;
}) {
  const avatar = useMemo(() => buildAvatarLayers(items, itemsById, BASE_URL), [items, itemsById]);

  // 아무것도 입지 않았으면 기본 아바타(속옷 차림)만 보여 준다
  if (!avatar.ok && avatar.reason === 'empty') {
    return (
      <div className={`preview preview--${variant === 'card' ? 'card' : 'full'}`}>
        <AvatarCanvas layers={[{ id: 'base', url: BASE_URL, order: BASE_LAYER_ORDER }]} idle={idle} />
      </div>
    );
  }

  if (!avatar.ok) {
    return (
      <div className="preview preview--fallback">
        <OutfitBoard items={items} itemsById={itemsById} ownedIds={ownedIds} compact={variant === 'card'} />
        {variant === 'full' && avatar.reason !== 'empty' && (
          <p className="preview__note">착용 이미지가 없는 아이템이 있어 아이템 카드로 보여 드려요.</p>
        )}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className="preview preview--card">
        <AvatarCanvas layers={avatar.layers} idle={idle} />
        <ItemStrip items={items} itemsById={itemsById} ownedIds={ownedIds} />
      </div>
    );
  }

  return (
    <div className="preview preview--full">
      <AvatarCanvas layers={avatar.layers} />
      <OutfitBoard items={items} itemsById={itemsById} ownedIds={ownedIds} compact />
    </div>
  );
}

/** 512×800 캔버스에 정렬된 레이어를 그대로 겹친다 (크기·위치 변경 없음) */
export function AvatarCanvas({ layers, idle = false }: { layers: AvatarLayer[]; idle?: boolean }) {
  return (
    <div className="avatar" style={{ aspectRatio: `${AVATAR_CANVAS.width} / ${AVATAR_CANVAS.height}` }} role="img" aria-label="코디 착용 미리보기">
      {idle ? (
        <IdleLayers layers={layers} />
      ) : (
        layers.map((l) => <img key={l.id} src={l.url} alt="" draggable={false} style={{ zIndex: l.order }} />)
      )}
    </div>
  );
}

function ItemStrip({ items, itemsById, ownedIds }: { items: OutfitItems; itemsById: Map<string, Item>; ownedIds?: Set<string> }) {
  return (
    <div className="strip">
      {SLOTS.map((s) => {
        const it = items[s] ? itemsById.get(items[s]!) : undefined;
        return it ? <ItemThumb key={s} item={it} missing={!!ownedIds && !ownedIds.has(it.id)} /> : null;
      })}
    </div>
  );
}

/** 옷장을 스크롤할 때 화면 구석에 띄우는 작은 아바타 — 홈 아바타처럼 움직인다 (착용 이미지가 없으면 아이템 줄) */
export function MiniAvatar({ items, itemsById }: { items: OutfitItems; itemsById: Map<string, Item> }) {
  const avatar = useMemo(() => buildAvatarLayers(items, itemsById, BASE_URL), [items, itemsById]);
  if (avatar.ok) return <AvatarCanvas layers={avatar.layers} idle />;
  if (avatar.reason === 'empty') return <AvatarCanvas layers={[{ id: 'base', url: BASE_URL, order: BASE_LAYER_ORDER }]} idle />;
  return <ItemStrip items={items} itemsById={itemsById} />;
}
