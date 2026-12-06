// 추천 규칙(문서 5-2, 6-3, 6-4)의 순수 로직. 네트워크 호출 없음 → 단위 테스트 대상.
import { MAIN_SLOTS, SLOTS, SLOT_LABEL, type Slot } from '../../shared/catalog.js';
import { mainKeyOf } from '../../shared/outfit.js';
import type { Feasibility, Item, OutfitItems, RecommendedOutfit, RequestFocus, Scores } from '../../shared/types.js';
import { itemMatchesConcept, type Concept } from './keywords.js';

// ---------------------------------------------------------------- 충족 수준 (5-2 ⑥)

export interface ConceptStatus {
  concept: Concept;
  level: Feasibility;
  mainMatches: string[];
  otherMatches: string[];
  /** 색상 요청인데, 그 색이 아이템의 주색(첫 번째 색)이 아니라 보조 색으로만 들어간 경우 → 화면에서 잘 안 보인다 */
  accentOnly: boolean;
}

export interface FeasibilityResult {
  level: Feasibility;
  statuses: ConceptStatus[];
}

export function assessFeasibility(items: Item[], concepts: Concept[]): FeasibilityResult {
  // 사전에 없는 자연어 요청 → 판단하지 않고 full (해석은 AI에게)
  if (concepts.length === 0) return { level: 'full', statuses: [] };

  const statuses = concepts.map<ConceptStatus>((concept) => {
    const matches = items.filter((it) => itemMatchesConcept(it, concept));
    const mainMatches = matches.filter((it) => MAIN_SLOTS.includes(it.category)).map((it) => it.id);
    const otherMatches = matches.filter((it) => !MAIN_SLOTS.includes(it.category)).map((it) => it.id);
    let level: Feasibility;
    if (concept.kind === 'point') {
      // 포인트 아이템은 액세서리로 넣는 것이 자연스러우므로 어디에든 있으면 충족
      level = matches.length > 0 ? 'full' : 'none';
    } else {
      level = mainMatches.length > 0 ? 'full' : otherMatches.length > 0 ? 'partial' : 'none';
    }
    const accentOnly =
      concept.kind === 'color' && matches.length > 0 && !matches.some((it) => concept.colors?.includes(it.colors[0] ?? ''));
    return { concept, level, mainMatches, otherMatches, accentOnly };
  });

  const levels = statuses.map((s) => s.level);
  const level: Feasibility = levels.every((l) => l === 'full') ? 'full' : levels.every((l) => l === 'none') ? 'none' : 'partial';
  return { level, statuses };
}

// ---------------------------------------------------------------- 메인 조합 (5-2 ⑤)

export function allMainCombos(items: Item[]): string[] {
  const of = (slot: Slot) => items.filter((it) => it.category === slot).map((it) => it.id);
  const combos = [...of('onepiece')];
  for (const t of of('top')) for (const b of of('bottom')) combos.push(`${t}+${b}`);
  return combos;
}

export function remainingCombos(items: Item[], exclude: string[]): string[] {
  const ex = new Set(exclude);
  return allMainCombos(items).filter((k) => !ex.has(k));
}

// ---------------------------------------------------------------- 사전 필터링 (6-3)

export const PREFILTER_THRESHOLD = 60;
const KEEP_PER_SLOT: Record<Slot, number> = { onepiece: 5, top: 5, bottom: 5, shoes: 3, head: 3, right_hand: 3, body: 3 };
const EXTRA_LOW_RELEVANCE = 2;

export function relevance(item: Item, concepts: Concept[]): number {
  return concepts.reduce((sum, c) => sum + (itemMatchesConcept(item, c) ? 1 : 0), 0);
}

/** 보유 아이템이 많을 때 카테고리별 관련도 상위 + 관련도 낮은 아이템 일부만 남긴다. */
export function prefilter(items: Item[], concepts: Concept[], rand: () => number = Math.random): Item[] {
  if (items.length <= PREFILTER_THRESHOLD) return items;
  const out: Item[] = [];
  for (const slot of SLOTS) {
    const inSlot = items
      .filter((it) => it.category === slot)
      .map((it) => ({ it, r: relevance(it, concepts), tie: rand() }))
      .sort((a, b) => b.r - a.r || a.tie - b.tie);
    const top = inSlot.slice(0, KEEP_PER_SLOT[slot]);
    const rest = inSlot.slice(KEEP_PER_SLOT[slot]).sort((a, b) => a.r - b.r || a.tie - b.tie);
    out.push(...top.map((x) => x.it), ...rest.slice(0, EXTRA_LOW_RELEVANCE).map((x) => x.it));
  }
  return out;
}

// ---------------------------------------------------------------- 검증 (6-4)

export interface RawCandidate {
  title: string;
  items: Partial<Record<Slot, string | null>>;
  scores: Partial<Scores>;
  reason: string;
}

export interface ValidCandidate {
  title: string;
  items: OutfitItems;
  scores: Scores;
  reason: string;
  mainKey: string;
}

export interface ValidationResult {
  valid: ValidCandidate[];
  errors: string[];
}

const clampScore = (n: unknown) => {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : 5;
  return Math.min(10, Math.max(1, v));
};

export function validateCandidates(
  raws: RawCandidate[],
  owned: Item[],
  opts: { exclude: string[]; requirePoint: boolean },
): ValidationResult {
  const byId = new Map(owned.map((it) => [it.id, it]));
  const seen = new Set(opts.exclude);
  const valid: ValidCandidate[] = [];
  const errors: string[] = [];

  raws.forEach((raw, idx) => {
    const label = `후보 ${idx + 1}(${raw.title ?? '이름 없음'})`;
    const items = {} as OutfitItems;
    let problem: string | null = null;

    for (const slot of SLOTS) {
      const id = raw.items?.[slot] ?? null;
      items[slot] = id;
      if (!id) continue;
      const it = byId.get(id);
      if (!it) problem ??= `${label}: 보유하지 않은 아이템 ${id} 사용`;
      else if (it.category !== slot) problem ??= `${label}: ${id}는 ${SLOT_LABEL[it.category]}인데 ${SLOT_LABEL[slot]} 슬롯에 넣음`;
    }

    const mainKey = mainKeyOf(items);
    if (!problem && !mainKey) {
      problem = items.onepiece
        ? `${label}: 원피스와 상의·하의를 함께 사용함`
        : `${label}: 원피스 1개 또는 상의+하의 조합이 아님`;
    }
    if (!problem && mainKey && seen.has(mainKey)) {
      problem = `${label}: 이미 보여줬거나 다른 후보와 같은 메인 조합(${mainKey})`;
    }
    if (!problem && raw.reason) {
      // 추천 이유가 이 코디에 없는 다른 보유 아이템을 설명하면(후보끼리 설명이 뒤섞인 경우) 탈락
      const inOutfit = SLOTS.map((s) => items[s]).filter((x): x is string => !!x).map((x) => byId.get(x)?.name ?? '');
      const ghost = owned.find(
        (it) => it.name.length >= 4 && !inOutfit.includes(it.name) && raw.reason.includes(it.name) && !inOutfit.some((n) => n.includes(it.name)),
      );
      if (ghost) problem = `${label}: 추천 이유에 이 코디에 없는 '${ghost.name}'을(를) 언급함 — reason에는 그 후보 items의 아이템만 쓰세요`;
    }
    if (!problem && opts.requirePoint) {
      const hasPoint = SLOTS.some((s) => {
        const id = items[s];
        const it = id ? byId.get(id) : undefined;
        return !!it && (it.tags.includes('포인트') || it.tags.includes('유니크'));
      });
      if (!hasPoint) problem = `${label}: '포인트' 또는 '유니크' 태그 아이템이 없음`;
    }

    if (problem) {
      errors.push(problem);
      return;
    }
    seen.add(mainKey!);
    valid.push({
      title: (raw.title || '추천 코디').trim(),
      items,
      scores: {
        color: clampScore(raw.scores?.color),
        style: clampScore(raw.scores?.style),
        request_fit: clampScore(raw.scores?.request_fit),
        silhouette: clampScore(raw.scores?.silhouette),
      },
      reason: (raw.reason || '').trim(),
      mainKey: mainKey!,
    });
  });

  return { valid, errors };
}

// ---------------------------------------------------------------- 가중합 + 다양성 (5-2 ④⑤)

export const WEIGHT_PRESETS: Record<RequestFocus, Scores> = {
  balanced: { color: 0.25, style: 0.35, request_fit: 0.3, silhouette: 0.1 },
  color: { color: 0.4, style: 0.25, request_fit: 0.25, silhouette: 0.1 },
  style: { color: 0.2, style: 0.45, request_fit: 0.25, silhouette: 0.1 },
};

export function weightedScore(scores: Scores, focus: RequestFocus): number {
  const w = WEIGHT_PRESETS[focus] ?? WEIGHT_PRESETS.balanced;
  const v = scores.color * w.color + scores.style * w.style + scores.request_fit * w.request_fit + scores.silhouette * w.silhouette;
  return Math.round(v * 100) / 100;
}

const mainIds = (c: ValidCandidate) => [c.items.onepiece, c.items.top, c.items.bottom].filter((v): v is string => !!v);

/**
 * 요청한 스타일·분위기 키워드를 메인 의상(원피스/상의/하의)이 몇 개나 만족하는지.
 * AI 점수는 대체로 후하게 나와서, 요청과 동떨어진 후보가 다양성 규칙 때문에 뽑히는 것을 막는 데 쓴다.
 * 색상 키워드는 제외 — 색상은 액세서리·인접 색 대안으로도 살릴 수 있어서 AI 판단에 맡긴다.
 */
export function mainFitTier(c: Pick<ValidCandidate, 'items'>, owned: Item[], concepts: Concept[]): number {
  const byId = new Map(owned.map((it) => [it.id, it]));
  const mains = mainIds(c as ValidCandidate).map((id) => byId.get(id)).filter((x): x is Item => !!x);
  return concepts
    .filter((k) => k.kind === 'style' || k.kind === 'season')
    .filter((k) => mains.some((it) => itemMatchesConcept(it, k))).length;
}

/**
 * 가중합 순위대로 고르되, 원피스·상의·하의가 겹치지 않는 후보를 먼저 고른다. 부족하면 메인 조합만 다르면 허용.
 * tierOf가 주어지면 요청 반영도가 가장 높은 후보들 안에서만 다양성을 우선하고,
 * 그다음은 반영도 → 가중합 순서로 채운다. (요청과 안 맞는 후보보다 메인 아이템이 겹치는 맞는 후보가 낫다)
 */
export function rankAndSelect(
  cands: ValidCandidate[],
  focus: RequestFocus,
  limit = 3,
  tierOf: (c: ValidCandidate) => number = () => 0,
): RecommendedOutfit[] {
  const ranked = cands
    .map((c) => ({ ...c, weighted: weightedScore(c.scores, focus), tier: tierOf(c) }))
    .sort((a, b) => b.tier - a.tier || b.weighted - a.weighted);
  const topTier = ranked[0]?.tier ?? 0;

  const picked: typeof ranked = [];
  const used = new Set<string>();
  for (const c of ranked) {
    if (picked.length >= limit) break;
    if (c.tier < topTier) break;
    if (mainIds(c).some((id) => used.has(id))) continue;
    picked.push(c);
    mainIds(c).forEach((id) => used.add(id));
  }
  // 완화 단계: 메인 조합만 다르면 허용하되, 같은 메인 아이템이 세 후보 모두에 들어가지는 않게(최대 2번) 한다.
  const uses = new Map<string, number>();
  picked.forEach((c) => mainIds(c).forEach((id) => uses.set(id, (uses.get(id) ?? 0) + 1)));
  for (const c of ranked) {
    if (picked.length >= limit) break;
    if (picked.includes(c) || mainIds(c).some((id) => (uses.get(id) ?? 0) >= 2)) continue;
    picked.push(c);
    mainIds(c).forEach((id) => uses.set(id, (uses.get(id) ?? 0) + 1));
  }
  for (const c of ranked) {
    if (picked.length >= limit) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked
    .sort((a, b) => b.tier - a.tier || b.weighted - a.weighted)
    .map(({ tier: _tier, ...rest }) => rest);
}
