import { SLOT_LABEL, type Slot } from '../../shared/catalog';
import type { Item, OutfitItems } from '../../shared/types';
import { ItemThumb } from './ItemThumb';

/** 구성 아이템 썸네일 격자 (문서 6-6 2안). 아바타 합성은 OutfitPreview가 함께 보여 준다. */
export function OutfitBoard({
  items,
  itemsById,
  ownedIds,
  compact = false,
}: {
  items: OutfitItems;
  itemsById: Map<string, Item>;
  /** 주면 이 목록에 없는 아이템을 흐리게 + "미보유"로 표시 */
  ownedIds?: Set<string>;
  compact?: boolean;
}) {
  const get = (slot: Slot) => {
    const id = items[slot];
    return id ? itemsById.get(id) : undefined;
  };
  const cell = (slot: Slot, area: string) => {
    const it = get(slot);
    return (
      <div className={`board__cell board__cell--${area} ${it ? '' : 'board__cell--empty'}`} key={slot}>
        {it ? (
          <ItemThumb item={it} missing={!!ownedIds && !ownedIds.has(it.id)} badge={!compact && ownedIds && !ownedIds.has(it.id) ? '미보유' : undefined} />
        ) : (
          !compact && <span className="board__placeholder">{SLOT_LABEL[slot]}</span>
        )}
      </div>
    );
  };

  const onepiece = !!items.onepiece;
  return (
    <div className={`board ${compact ? 'board--compact' : ''} ${onepiece ? 'board--onepiece' : 'board--split'}`}>
      {cell('head', 'head')}
      {onepiece ? cell('onepiece', 'main') : [cell('top', 'top'), cell('bottom', 'bottom')]}
      {cell('right_hand', 'hand')}
      {cell('body', 'body')}
      {cell('shoes', 'shoes')}
    </div>
  );
}

/** 코디 구성 아이템을 "카테고리 · 이름" 목록으로 */
export function OutfitItemList({
  items,
  itemsById,
  ownedIds,
}: {
  items: OutfitItems;
  itemsById: Map<string, Item>;
  ownedIds?: Set<string>;
}) {
  return (
    <ul className="item-list">
      {(Object.keys(items) as Slot[])
        .filter((s) => items[s])
        .map((s) => (
          <li key={s}>
            <span className="item-list__cat">{SLOT_LABEL[s]}</span>
            <span>
              {itemsById.get(items[s]!)?.name ?? items[s]}
              {ownedIds && !ownedIds.has(items[s]!) && <span className="item-list__missing"> · 미보유</span>}
            </span>
          </li>
        ))}
    </ul>
  );
}
