import { describe, expect, it } from 'vitest';
import { emptyOutfit, toggleWear } from '../shared/outfit';
import type { OutfitItems } from '../shared/types';

const o = (x: Partial<OutfitItems>): OutfitItems => ({ ...emptyOutfit(), ...x });
const pick = (x: OutfitItems) => Object.fromEntries(Object.entries(x).filter(([, v]) => v));

describe('직접 갈아입기 규칙', () => {
  it('같은 카테고리는 교체', () => {
    expect(pick(toggleWear(o({ top: 'T01', bottom: 'B01' }), { id: 'T05', category: 'top' }))).toEqual({ top: 'T05', bottom: 'B01' });
    expect(pick(toggleWear(o({ head: 'H01' }), { id: 'H04', category: 'head' }))).toEqual({ head: 'H04' });
  });
  it('원피스를 입고 있을 때 상의를 입으면 원피스 대신 상의만', () => {
    expect(pick(toggleWear(o({ onepiece: 'D07', shoes: 'S01' }), { id: 'T05', category: 'top' }))).toEqual({ top: 'T05', shoes: 'S01' });
    expect(pick(toggleWear(o({ onepiece: 'D07' }), { id: 'B06', category: 'bottom' }))).toEqual({ bottom: 'B06' });
  });
  it('상의·하의를 입고 있을 때 원피스를 입으면 둘 다 벗는다', () => {
    expect(pick(toggleWear(o({ top: 'T05', bottom: 'B06', head: 'H04' }), { id: 'D06', category: 'onepiece' }))).toEqual({ onepiece: 'D06', head: 'H04' });
  });
  it('이미 입은 아이템을 다시 누르면 벗는다', () => {
    expect(pick(toggleWear(o({ top: 'T05', bottom: 'B06' }), { id: 'T05', category: 'top' }))).toEqual({ bottom: 'B06' });
    expect(pick(toggleWear(o({ onepiece: 'D07' }), { id: 'D07', category: 'onepiece' }))).toEqual({});
  });
  it('액세서리·신발은 다른 슬롯에 영향을 주지 않는다', () => {
    expect(pick(toggleWear(o({ onepiece: 'D07' }), { id: 'A02', category: 'body' }))).toEqual({ onepiece: 'D07', body: 'A02' });
  });
});
