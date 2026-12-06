import type { ColorFamily, Slot } from './catalog.js';

export interface Item {
  id: string;
  name: string;
  category: Slot;
  colors: string[];
  color_families: ColorFamily[];
  tags: string[];
  image_url: string | null;
  layer_url: string | null;
  layer_order: number;
  /** false면 AI 추천에서 제외 (DB에 컬럼이 없으면 undefined) */
  recommendable?: boolean;
}

/** 슬롯별 아이템 ID. 비어 있는 슬롯은 null */
export type OutfitItems = Record<Slot, string | null>;

export type Feasibility = 'full' | 'partial' | 'none';
export type RequestFocus = 'color' | 'style' | 'balanced';

export interface Scores {
  color: number;
  style: number;
  request_fit: number;
  silhouette: number;
}

export interface RecommendedOutfit {
  title: string;
  items: OutfitItems;
  scores: Scores;
  weighted: number;
  reason: string;
  mainKey: string;
}

export interface RecommendRequestBody {
  request: string;
  chips: string[];
  /** 지금까지 보여준 메인 조합 키 (예: "D07", "T05+B06") */
  exclude: string[];
}

export type RecommendResponse =
  | {
      status: 'ok';
      request_focus: RequestFocus;
      feasibility: Feasibility;
      feasibility_note: string | null;
      candidates: RecommendedOutfit[];
      /** 이번 결과를 제외 목록에 넣은 뒤 남은 메인 조합 수 */
      remaining: number;
      elapsed_ms: number;
    }
  | { status: 'exhausted'; message: string }
  | { status: 'error'; code: 'timeout' | 'no_valid' | 'unauthorized' | 'bad_request' | 'server'; message: string };
