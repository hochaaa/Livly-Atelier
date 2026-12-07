// 블라인드 비교 평가 세트 만들기 — `npm run blind:make` 로 실행 (scripts/blind-make.mjs가 이 파일을 불러온다).
//
// 요청 10종마다 (1) 앱과 같은 추천 코드로 받은 AI 추천 3개와 (2) 규칙만 지킨 무작위 코디 3개를 만든다.
// 무작위 코디: 메인 의상(원피스, 또는 상의+하의)을 무작위로 고르고, 신발·액세서리는
// AI 추천이 그 슬롯을 채운 비율과 같은 확률로 무작위 아이템을 넣는다 (아이템 수로 구별되지 않게).
//
// 결과
// - public/blind-set.json: 평가 페이지(/blind)가 읽는 코디 목록. 어느 쪽이 AI인지는 들어 있지 않다.
// - eval-results/blind-key-*.json: 코디별 정답(AI/무작위)과 AI의 코디명·추천 이유. 집계할 때만 쓴다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CATALOG, SLOTS, colorFamiliesOf, isRecommendable, type Slot } from '../shared/catalog.js';
import { emptyOutfit, mainKeyOf } from '../shared/outfit.js';
import type { Item, OutfitItems, RecommendResponse } from '../shared/types.js';
import { handleRecommend } from '../api/_lib/handler.js';

interface BlindRequest {
  id: string;
  /** 평가 화면에 보여 줄 요청 문장 */
  label: string;
  request: string;
  chips: string[];
}

const REQUESTS: BlindRequest[] = [
  { id: 'cute', label: '귀여운 (키워드 선택)', request: '', chips: ['cute'] },
  { id: 'vintage', label: '빈티지 (키워드 선택)', request: '', chips: ['vintage'] },
  { id: 'casual', label: '캐주얼 (키워드 선택)', request: '', chips: ['casual'] },
  { id: 'autumn', label: '가을 느낌 (키워드 선택)', request: '', chips: ['autumn'] },
  { id: 'lovely', label: '러블리한 코디 추천해 줘', request: '러블리한 코디 추천해 줘', chips: [] },
  { id: 'cute-vintage', label: '귀엽고 빈티지한 코디', request: '귀엽고 빈티지한 코디', chips: [] },
  { id: 'street', label: '힙한 스트릿 스포티룩', request: '힙한 스트릿 스포티룩', chips: [] },
  { id: 'gothic', label: '어둡고 고딕한 분위기로 입혀줘', request: '어둡고 고딕한 분위기로 입혀줘', chips: [] },
  { id: 'party', label: '친구 생일 파티에 입고 갈 파티룩', request: '친구 생일 파티에 입고 갈 파티룩', chips: [] },
  { id: 'sea', label: '여름 바다 느낌으로 시원하게', request: '여름 바다 느낌으로 시원하게', chips: [] },
];

const PER_SIDE = 3;
const OPTIONAL_SLOTS: Slot[] = ['shoes', 'head', 'right_hand', 'body'];

const ITEMS: Item[] = CATALOG.map((c) => ({
  ...c,
  color_families: colorFamiliesOf(c.colors),
  image_url: null,
  layer_url: null,
})) as Item[];
const POOL = ITEMS.filter(isRecommendable);
const bySlot = (s: Slot) => POOL.filter((it) => it.category === s);

// 재현 가능한 무작위 (같은 seed면 같은 결과)
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function allMainCombos(): OutfitItems[] {
  const out: OutfitItems[] = [];
  for (const d of bySlot('onepiece')) out.push({ ...emptyOutfit(), onepiece: d.id });
  for (const t of bySlot('top')) for (const b of bySlot('bottom')) out.push({ ...emptyOutfit(), top: t.id, bottom: b.id });
  return out;
}

async function askAi(r: BlindRequest, env: Record<string, string | undefined>): Promise<{ outfits: { items: OutfitItems; title: string; reason: string }[]; ms: number }> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const t0 = Date.now();
    const origLog = console.log;
    console.log = () => {};
    let body: RecommendResponse;
    try {
      const out = await handleRecommend(
        { method: 'POST', body: { request: r.request, chips: r.chips, exclude: [] }, authorization: 'Bearer blind', env },
        { loadOwnedItems: async () => ITEMS, llm: { apiKey: env.OPENAI_API_KEY ?? '', model: env.OPENAI_MODEL || 'gpt-4.1-mini' } },
      );
      body = out.body as RecommendResponse;
    } finally {
      console.log = origLog;
    }
    const ms = Date.now() - t0;
    if (body.status === 'ok' && body.candidates.length >= PER_SIDE) {
      return { outfits: body.candidates.slice(0, PER_SIDE).map((c) => ({ items: c.items, title: c.title, reason: c.reason })), ms };
    }
    console.log(`  ${r.id}: AI 추천 ${attempt}차 실패 (${body.status === 'ok' ? `후보 ${body.candidates.length}개` : body.status}), ${attempt === 1 ? '다시 시도' : '건너뜀'}`);
  }
  return { outfits: [], ms: 0 };
}

export async function main(opts: { env: Record<string, string | undefined>; root: string; seed: number }) {
  const { env, root, seed } = opts;
  if (!env.OPENAI_API_KEY) throw new Error('.env.local에 OPENAI_API_KEY가 없습니다.');
  const rand = mulberry32(seed);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];

  console.log(`블라인드 평가 세트 만들기: 요청 ${REQUESTS.length}종 × (AI ${PER_SIDE}개 + 무작위 ${PER_SIDE}개)\n`);

  // 1) AI 추천
  const ai: Record<string, { items: OutfitItems; title: string; reason: string }[]> = {};
  const times: number[] = [];
  for (const [i, r] of REQUESTS.entries()) {
    const { outfits, ms } = await askAi(r, env);
    ai[r.id] = outfits;
    if (ms) times.push(ms);
    console.log(`[${String(i + 1).padStart(2)}/${REQUESTS.length}] ${r.label} — AI 추천 ${outfits.length}개${ms ? `, ${(ms / 1000).toFixed(1)}초` : ''}`);
  }

  // 2) AI가 신발·액세서리 슬롯을 채운 비율 → 무작위 코디도 같은 비율로 채운다
  const aiAll = Object.values(ai).flat();
  const fillRate = Object.fromEntries(
    OPTIONAL_SLOTS.map((s) => [s, aiAll.length ? aiAll.filter((o) => o.items[s]).length / aiAll.length : 0.5]),
  ) as Record<Slot, number>;

  // 3) 무작위 코디 + 섞기
  const combos = allMainCombos();
  const outfits: { id: string; request: string; items: OutfitItems }[] = [];
  const key: { id: string; request: string; source: 'ai' | 'random'; title?: string; reason?: string }[] = [];
  let n = 0;
  const nextId = () => `o${String(++n).padStart(2, '0')}`;

  for (const r of REQUESTS) {
    if (!ai[r.id].length) continue;
    const used = new Set(ai[r.id].map((o) => mainKeyOf(o.items)));
    const group: { items: OutfitItems; source: 'ai' | 'random'; title?: string; reason?: string }[] = ai[r.id].map((o) => ({ ...o, source: 'ai' as const }));
    while (group.filter((g) => g.source === 'random').length < PER_SIDE) {
      const main = pick(combos);
      const mk = mainKeyOf(main)!;
      if (used.has(mk)) continue;
      used.add(mk);
      const items: OutfitItems = { ...main };
      for (const s of OPTIONAL_SLOTS) if (rand() < fillRate[s]) items[s] = pick(bySlot(s)).id;
      group.push({ items, source: 'random' });
    }
    // 같은 요청 안에서 순서를 섞어 번호만으로는 구별되지 않게 한다 (평가 화면은 평가자마다 다시 섞는다)
    for (let i = group.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [group[i], group[j]] = [group[j], group[i]];
    }
    for (const g of group) {
      const id = nextId();
      outfits.push({ id, request: r.id, items: Object.fromEntries(SLOTS.filter((s) => g.items[s]).map((s) => [s, g.items[s]])) as OutfitItems });
      key.push({ id, request: r.id, source: g.source, title: g.title, reason: g.reason });
    }
  }

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const setId = `blind-${stamp}`;
  const set = { setId, requests: REQUESTS.filter((r) => ai[r.id].length).map((r) => ({ id: r.id, label: r.label })), outfits };
  writeFileSync(resolve(root, 'public', 'blind-set.json'), JSON.stringify(set, null, 1));
  const dir = resolve(root, 'eval-results');
  mkdirSync(dir, { recursive: true });
  const keyPath = resolve(dir, `blind-key-${stamp}.json`);
  writeFileSync(keyPath, JSON.stringify({ setId, seed, model: env.OPENAI_MODEL || 'gpt-4.1-mini', fillRate, aiMs: times, key }, null, 2));

  const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length / 1000 : 0;
  console.log(`\n코디 ${outfits.length}개 (AI ${key.filter((k) => k.source === 'ai').length} · 무작위 ${key.filter((k) => k.source === 'random').length}), AI 평균 응답 ${avg.toFixed(1)}초`);
  console.log(`평가 페이지용: public/blind-set.json`);
  console.log(`정답 파일(평가자에게 보내지 마세요): ${keyPath}`);
}
