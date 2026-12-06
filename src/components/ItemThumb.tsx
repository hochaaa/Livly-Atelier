import { useState } from 'react';
import { COLOR_HEX } from '../../shared/catalog';
import type { Item } from '../../shared/types';

/** 아이템 이미지. public/items/<ID>.png가 없으면 색상 카드로 대신 보여준다. */
export function itemImageSrc(item: Pick<Item, 'id' | 'image_url'>): string {
  return item.image_url || `/items/${item.id}.png`;
}

export function ItemThumb({ item, label = false, badge, missing = false }: { item: Item; label?: boolean; badge?: string; missing?: boolean }) {
  const [failed, setFailed] = useState(false);
  const stops = item.colors.map((c) => COLOR_HEX[c] ?? '#ddd');
  const bg =
    stops.length === 1
      ? stops[0]
      : `linear-gradient(135deg, ${stops.map((c, i) => `${c} ${(i / stops.length) * 100}% ${((i + 1) / stops.length) * 100}%`).join(', ')})`;

  return (
    <figure className={`thumb ${missing ? 'thumb--missing' : ''}`} title={item.name}>
      <div className="thumb__img">
        {!failed ? (
          <img src={itemImageSrc(item)} alt={item.name} loading="lazy" onError={() => setFailed(true)} />
        ) : (
          <div className="thumb__swatch" style={{ background: bg }} aria-label={item.name}>
            <span>{item.id}</span>
          </div>
        )}
        {badge && <span className="thumb__badge">{badge}</span>}
      </div>
      {label && <figcaption className="thumb__name">{item.name}</figcaption>}
    </figure>
  );
}
