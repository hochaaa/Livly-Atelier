import { describe, expect, it } from 'vitest';
import { BASE_LAYER_ORDER, buildAvatarLayers, INCOMPATIBLE_COMBOS } from '../shared/avatar';
import { CATALOG, colorFamiliesOf } from '../shared/catalog';
import { emptyOutfit } from '../shared/outfit';
import type { Item, OutfitItems } from '../shared/types';

// 착용 이미지가 없는 아이템이 있는 상황을 만들기 위해 H06만 layer_url을 비운다 (테스트용)
const NO_LAYER = new Set(['H06']);
const ITEMS = new Map<string, Item>(
  CATALOG.map((c) => [
    c.id,
    { ...c, color_families: colorFamiliesOf(c.colors), image_url: null, layer_url: NO_LAYER.has(c.id) ? null : `L/${c.id}.png` },
  ]),
);
const outfit = (o: Partial<OutfitItems>): OutfitItems => ({ ...emptyOutfit(), ...o });
const order = (r: ReturnType<typeof buildAvatarLayers>) => (r.ok ? r.layers.map((l) => `${l.id}:${l.order}`) : r);

describe('아바타 합성 레이어', () => {
  it('기본 아바타(10) 위에 신발 20 → 상의 30 → 하의 40 → 바디 50 → 오른손 60 → 머리 70', () => {
    const r = buildAvatarLayers(outfit({ top: 'T05', bottom: 'B06', shoes: 'S01', head: 'H04', right_hand: 'R01', body: 'A01' }), ITEMS, 'BASE');
    expect(order(r)).toEqual(['base:10', 'S01:20', 'T05:30', 'B06:40', 'A01:50', 'R01:60', 'H04:70']);
  });

  it('A01 사과 크로스백은 D01 고딕 코트와 함께일 때만 조합 전용 레이어를 쓴다', () => {
    const url = (r: ReturnType<typeof buildAvatarLayers>) => (r.ok ? r.layers.find((l) => l.id === 'A01')?.url : null);
    expect(url(buildAvatarLayers(outfit({ onepiece: 'D01', body: 'A01' }), ITEMS, 'BASE'))).toBe('L/A01__D01.png');
    expect(url(buildAvatarLayers(outfit({ onepiece: 'D04', body: 'A01' }), ITEMS, 'BASE'))).toBe('L/A01.png');
    // Supabase 공개 주소 형태에서도 파일 이름만 바뀐다
    const sb = new Map(ITEMS);
    sb.set('A01', { ...ITEMS.get('A01')!, layer_url: 'https://x.supabase.co/storage/v1/object/public/wearables/items/A01.png' });
    expect(url(buildAvatarLayers(outfit({ onepiece: 'D01', body: 'A01' }), sb, 'BASE'))).toBe(
      'https://x.supabase.co/storage/v1/object/public/wearables/items/A01__D01.png',
    );
  });

  it('A02 꼬리는 기본 아바타 뒤(5)에 그린다', () => {
    const r = buildAvatarLayers(outfit({ onepiece: 'D03', body: 'A02' }), ITEMS, 'BASE');
    expect(order(r)).toEqual(['A02:5', 'base:10', 'D03:40']);
  });

  it('D07을 입으면 신발이 의상 위(45)로 올라간다', () => {
    const r = buildAvatarLayers(outfit({ onepiece: 'D07', shoes: 'S02', head: 'H04' }), ITEMS, 'BASE');
    expect(order(r)).toEqual(['base:10', 'D07:40', 'S02:45', 'H04:70']);
    // D07이 아니면 신발은 그대로 20
    expect(order(buildAvatarLayers(outfit({ onepiece: 'D06', shoes: 'S02' }), ITEMS, 'BASE'))).toEqual(['base:10', 'S02:20', 'D06:40']);
  });

  it('착용 레이어가 없는 아이템이 있으면 격자로 대체', () => {
    expect(buildAvatarLayers(outfit({ onepiece: 'D05', head: 'H06' }), ITEMS, 'BASE')).toEqual({ ok: false, reason: 'no_layer', ids: ['H06'] });
    expect(buildAvatarLayers(outfit({ top: 'T04', bottom: 'B03' }), ITEMS, 'BASE').ok).toBe(true);
  });

  it('부적절한 조합 목록에 걸리면 격자로 대체', () => {
    INCOMPATIBLE_COMBOS.push(['T03', 'R01']);
    try {
      expect(buildAvatarLayers(outfit({ top: 'T03', bottom: 'B04', right_hand: 'R01' }), ITEMS, 'BASE')).toMatchObject({ ok: false, reason: 'incompatible' });
      expect(buildAvatarLayers(outfit({ top: 'T03', bottom: 'B04' }), ITEMS, 'BASE').ok).toBe(true);
    } finally {
      INCOMPATIBLE_COMBOS.pop();
    }
  });

  it('빈 코디', () => {
    expect(buildAvatarLayers(emptyOutfit(), ITEMS, 'BASE')).toMatchObject({ ok: false, reason: 'empty' });
    expect(BASE_LAYER_ORDER).toBe(10);
  });
});
