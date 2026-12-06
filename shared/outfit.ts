import { SLOTS, type Slot } from './catalog.js';
import type { OutfitItems } from './types.js';

export function emptyOutfit(): OutfitItems {
  return Object.fromEntries(SLOTS.map((s) => [s, null])) as OutfitItems;
}

/** 저장/DB의 jsonb를 7개 슬롯이 모두 있는 형태로 정규화 */
export function normalizeOutfit(raw: Partial<Record<string, unknown>> | null | undefined): OutfitItems {
  const out = emptyOutfit();
  if (!raw) return out;
  for (const s of SLOTS) {
    const v = raw[s];
    out[s] = typeof v === 'string' && v.length > 0 ? v : null;
  }
  return out;
}

/** 메인 의상 조합 키: 원피스면 "D07", 상의+하의면 "T05+B06". 유효하지 않으면 null */
export function mainKeyOf(items: OutfitItems): string | null {
  if (items.onepiece && !items.top && !items.bottom) return items.onepiece;
  if (!items.onepiece && items.top && items.bottom) return `${items.top}+${items.bottom}`;
  return null;
}

/** 구성 아이템 전체 기준 키 (중복 저장 방지용) */
export function itemKeyOf(items: OutfitItems): string {
  return SLOTS.map((s) => items[s])
    .filter((v): v is string => !!v)
    .sort()
    .join('|');
}

export function outfitIds(items: OutfitItems): string[] {
  return SLOTS.map((s) => items[s]).filter((v): v is string => !!v);
}

export function slotEntries(items: OutfitItems): [Slot, string][] {
  return SLOTS.filter((s) => items[s]).map((s) => [s, items[s] as string]);
}

/**
 * 옷장에서 아이템 하나를 눌렀을 때의 다음 코디 (직접 갈아입기 규칙)
 * - 이미 입은 아이템이면 벗는다.
 * - 같은 카테고리는 교체 (겹쳐 입지 않음)
 * - 원피스를 입으면 상의·하의를 벗는다.
 * - 상의나 하의를 입으면 원피스를 벗는다. (상의만 / 하의만 입는 것도 허용 — 기본 아바타에 속옷이 있음)
 */
export function toggleWear(current: OutfitItems, item: { id: string; category: Slot }): OutfitItems {
  const next: OutfitItems = { ...current };
  if (next[item.category] === item.id) {
    next[item.category] = null;
    return next;
  }
  next[item.category] = item.id;
  if (item.category === 'onepiece') {
    next.top = null;
    next.bottom = null;
  } else if (item.category === 'top' || item.category === 'bottom') {
    next.onepiece = null;
  }
  return next;
}
