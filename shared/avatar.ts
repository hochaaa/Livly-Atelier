// 아바타 착용 합성 규칙 (assets/wearable_v1/manifest.json 기준)
// 모든 착용 레이어는 512×800 같은 캔버스에 이미 정렬되어 있으므로
// 크기·위치를 바꾸지 않고 같은 영역에 겹치기만 한다.
import { SLOTS, type Slot } from './catalog.js';
import type { Item, OutfitItems } from './types.js';

export const AVATAR_CANVAS = { width: 512, height: 800 } as const;

/** Supabase Storage 버킷과 경로 (scripts/upload-wearables.mjs와 같은 값) */
export const WEARABLE_BUCKET = 'wearables';
export const BASE_AVATAR_PATH = 'character/base.png';
export const wearableItemPath = (id: string) => `items/${id}.png`;

export function storagePublicUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${WEARABLE_BUCKET}/${path}`;
}

/** 기본 아바타 레이어 순서. A02(꼬리, 5)는 이보다 뒤에 그려진다. */
export const BASE_LAYER_ORDER = 10;

/** 특정 아이템을 입었을 때 다른 슬롯의 레이어 순서를 바꾸는 예외 규칙 */
export const CONDITIONAL_ORDER: Record<string, Partial<Record<Slot, number>>> = {
  // D07은 노란 양말이 레이어에 포함되어 있어, 신발을 의상(40) 위에 그려야 한다.
  D07: { shoes: 45 },
};

/**
 * 특정 의상과 함께 입을 때 다른 레이어 이미지를 쓰는 아이템 (게임 화면을 보고 만든 조합 전용 레이어).
 * { 아이템: { 함께 입은 아이템: 파일 이름 } } — 파일은 원래 레이어와 같은 폴더(items/)에 있다.
 * A01 사과 크로스백 + D01 고딕 코트: 게임에서는 가방의 왼쪽이 코트 소매 안으로 들어가 가려진다.
 */
export const LAYER_VARIANTS: Record<string, Record<string, string>> = {
  A01: { D01: 'A01__D01' },
};

/**
 * 같이 입혔을 때 합성 결과가 어색한 조합. 하나라도 포함되면 썸네일 격자로 대체한다.
 * 예: [['T03', 'R01']] — 지금은 시험한 조합 중 문제된 것이 없어 비어 있다.
 */
export const INCOMPATIBLE_COMBOS: string[][] = [];

export interface AvatarLayer {
  id: string;
  url: string;
  order: number;
}

export type AvatarResult = { ok: true; layers: AvatarLayer[] } | { ok: false; reason: 'empty' | 'no_layer' | 'incompatible'; ids: string[] };

/**
 * 코디를 아바타 레이어 목록으로 바꾼다.
 * 착용 레이어가 없는 아이템이 있거나 부적절한 조합이면 ok:false → 화면은 썸네일 격자로 대체.
 */
export function buildAvatarLayers(items: OutfitItems, itemsById: Map<string, Item>, baseUrl: string): AvatarResult {
  const entries = SLOTS.filter((s) => items[s]).map((s) => ({ slot: s, id: items[s] as string }));
  if (entries.length === 0) return { ok: false, reason: 'empty', ids: [] };

  const missing = entries.filter((e) => !itemsById.get(e.id)?.layer_url).map((e) => e.id);
  if (missing.length) return { ok: false, reason: 'no_layer', ids: missing };

  const ids = new Set(entries.map((e) => e.id));
  const bad = INCOMPATIBLE_COMBOS.find((combo) => combo.every((id) => ids.has(id)));
  if (bad) return { ok: false, reason: 'incompatible', ids: bad };

  const overrides: Partial<Record<Slot, number>> = {};
  for (const e of entries) Object.assign(overrides, CONDITIONAL_ORDER[e.id] ?? {});

  const layers: AvatarLayer[] = [
    { id: 'base', url: baseUrl, order: BASE_LAYER_ORDER },
    ...entries.map((e) => {
      const it = itemsById.get(e.id)!;
      const variant = Object.entries(LAYER_VARIANTS[e.id] ?? {}).find(([withId]) => ids.has(withId));
      const url = variant ? it.layer_url!.replace(/[^/?]+(\?.*)?$/, `${variant[1]}.png$1`) : it.layer_url!;
      return { id: e.id, url, order: overrides[e.slot] ?? it.layer_order };
    }),
  ];
  // 같은 순서값이면 슬롯 순서(원피스 → 상의 → 하의 …)를 유지 (Array.sort는 안정 정렬)
  layers.sort((a, b) => a.order - b.order);
  return { ok: true, layers };
}
