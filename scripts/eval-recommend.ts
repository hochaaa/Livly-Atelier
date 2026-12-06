// 추천 품질 점검 스크립트 — `npm run eval` 로 실행 (scripts/eval-recommend.mjs가 이 파일을 불러온다).
//
// 앱과 똑같은 추천 핸들러(api/_lib/handler.ts)를 그대로 호출한다. 로그인·Supabase 없이
// 보유 아이템만 코드 카탈로그(35개 전체 또는 5-1 예시 8개)로 바꿔 넣는다.
// 결과는 eval-results/ 폴더에 report-*.html(눈으로 보는 리포트)과 results-*.json(원자료)으로 저장된다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CATALOG, SAMPLE8_IDS, SLOTS, SLOT_LABEL, colorFamiliesOf, isRecommendable } from '../shared/catalog.js';
import { buildAvatarLayers } from '../shared/avatar.js';
import { mainKeyOf } from '../shared/outfit.js';
import type { Feasibility, Item, OutfitItems, RecommendResponse, RecommendedOutfit } from '../shared/types.js';
import { handleRecommend } from '../api/_lib/handler.js';
import { extractConcepts, itemMatchesConcept, type Concept } from '../api/_lib/keywords.js';

// ------------------------------------------------------------------ 점검할 요청

type Wardrobe = 'full' | 'sample8';
interface EvalCase {
  id: string;
  label: string;
  request: string;
  chips: string[];
  wardrobe: Wardrobe;
  expectFeasibility?: Feasibility;
  /** 다시 추천을 몇 번 연속으로 눌러 볼지 (기본 1 = 한 번만 추천) */
  rounds?: number;
}

const CASES: EvalCase[] = [
  { id: 'doc-example', label: '문서 5-4 예시', request: '내가 가진 의상으로 귀엽고 빈티지한 느낌의 코디를 추천해 줘!', chips: [], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'chip-cute', label: '칩: 귀여운', request: '', chips: ['cute'], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'chip-vintage', label: '칩: 빈티지', request: '', chips: ['vintage'], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'chip-casual', label: '칩: 캐주얼', request: '', chips: ['casual'], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'chip-point', label: '칩: 포인트 아이템', request: '', chips: ['point'], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'chip-autumn', label: '칩: 가을 느낌', request: '', chips: ['autumn'], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'chips-mix', label: '칩 2개: 귀여운 + 가을 느낌', request: '', chips: ['cute', 'autumn'], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'pink-full', label: '핑크 요청 (35개 옷장, 문서 5-6 case 2)', request: '핑크색 코디 추천해 줘!', chips: [], wardrobe: 'full', expectFeasibility: 'partial' },
  { id: 'pink-sample8', label: '핑크 요청 (8개 옷장, 문서 5-6 case 1)', request: '핑크색 코디 추천해 줘!', chips: [], wardrobe: 'sample8', expectFeasibility: 'none' },
  { id: 'purple', label: '보라색 요청', request: '보라색 느낌 나는 코디', chips: [], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'mono', label: '무채색 요청 (색상 강조)', request: '블랙 앤 화이트 모노톤 코디', chips: [], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'street', label: '스트릿·스포티', request: '힙한 스트릿 스포티룩', chips: [], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'gothic', label: '고딕·다크', request: '어둡고 고딕한 분위기로 입혀줘', chips: [], wardrobe: 'full' },
  { id: 'party', label: '사전에 없는 요청: 파티룩', request: '친구 생일 파티에 입고 갈 파티룩', chips: [], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'sea', label: '사전에 없는 요청: 바다 느낌', request: '여름 바다 느낌으로 시원하게', chips: [], wardrobe: 'full', expectFeasibility: 'full' },
  { id: 'cute-sample8', label: '귀엽고 빈티지 (8개 옷장)', request: '귀엽고 빈티지한 코디', chips: [], wardrobe: 'sample8', expectFeasibility: 'full' },
  { id: 'reroll', label: '다시 추천 3번 연속 (칩: 귀여운)', request: '', chips: ['cute'], wardrobe: 'full', rounds: 4 },
];

// ------------------------------------------------------------------ 옷장

function toItem(c: (typeof CATALOG)[number]): Item {
  return {
    id: c.id,
    name: c.name,
    category: c.category,
    colors: c.colors,
    color_families: colorFamiliesOf(c.colors),
    tags: c.tags,
    image_url: `../public/items/${c.id}.png`,
    layer_url: `../assets/wearable_v1/wearable/${c.id}.png`,
    layer_order: c.layer_order,
    recommendable: c.recommendable,
  };
}
const ALL_ITEMS = CATALOG.map(toItem);
const BY_ID = new Map(ALL_ITEMS.map((it) => [it.id, it]));
const WARDROBES: Record<Wardrobe, Item[]> = {
  full: ALL_ITEMS,
  sample8: ALL_ITEMS.filter((it) => SAMPLE8_IDS.includes(it.id)),
};
const BASE_URL = '../assets/wearable_v1/character/base.png';

// ------------------------------------------------------------------ 자동 점검

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

interface RunResult {
  caseId: string;
  repeat: number;
  round: number;
  request: string;
  chips: string[];
  wardrobe: Wardrobe;
  exclude: string[];
  ms: number;
  response: RecommendResponse;
  logs: string[];
  checks: Check[];
}

const sentenceCount = (s: string) => s.split(/(?<=[.!?。])\s+|(?<=다\.)|(?<=요\.)/).filter((x) => x.trim().length > 3).length;

function idsOf(o: OutfitItems): string[] {
  return SLOTS.map((s) => o[s]).filter((x): x is string => !!x);
}

function autoChecks(c: EvalCase, res: RecommendResponse, ms: number, logs: string[], concepts: Concept[]): Check[] {
  const checks: Check[] = [];
  checks.push({ name: '응답 시간', ok: ms <= 15_000, detail: `${(ms / 1000).toFixed(1)}초${ms > 15_000 ? ' (15초 초과 — 화면 제한 20초에 가까움)' : ''}` });
  if (res.status !== 'ok') {
    checks.push({ name: '응답 상태', ok: res.status === 'exhausted', detail: res.status === 'exhausted' ? res.message : `${res.code}: ${res.message}` });
    return checks;
  }
  const cands = res.candidates;
  checks.push({ name: '후보 수', ok: cands.length === 3 || res.remaining === 0, detail: `${cands.length}개` });

  const retry = logs.some((l) => l.includes('재요청 응답'));
  const rejected = logs.map((l) => /탈락 (\d+)개/.exec(l)?.[1]).find(Boolean);
  checks.push({
    name: 'AI 응답 규칙 준수',
    ok: !rejected,
    detail: rejected ? `1차 응답 중 ${rejected}개가 규칙 위반으로 탈락${retry ? ', 재요청으로 보충' : ''}` : '탈락 없음',
  });

  if (c.expectFeasibility) {
    checks.push({ name: '충족 수준', ok: res.feasibility === c.expectFeasibility, detail: `기대 ${c.expectFeasibility} / 실제 ${res.feasibility}` });
  }
  if (res.feasibility !== 'full') {
    checks.push({ name: '추천 불가 안내 문구', ok: !!res.feasibility_note, detail: res.feasibility_note ?? '없음' });
  }

  // 메인 의상 다양성: 3개끼리 원피스·상의·하의가 겹치는 쌍
  let overlaps = 0;
  for (let i = 0; i < cands.length; i++)
    for (let j = i + 1; j < cands.length; j++)
      if (['onepiece', 'top', 'bottom'].some((s) => cands[i].items[s as 'top'] && cands[i].items[s as 'top'] === cands[j].items[s as 'top'])) overlaps++;
  checks.push({ name: '메인 의상 다양성', ok: overlaps === 0, detail: overlaps ? `메인 아이템이 겹치는 후보 쌍 ${overlaps}개` : '겹치는 메인 아이템 없음' });

  // 요청 반영: 스타일·분위기 키워드는 메인 의상(원피스/상의/하의)이, 색상 키워드는 아무 아이템이나 맞으면 반영으로 본다.
  // 충족 수준이 partial/none이면 대안 코디가 정상이므로 참고용으로만 표시한다.
  for (const concept of concepts) {
    if (concept.kind === 'point') continue; // 포인트 규칙은 코드 검증에서 강제
    const mainOnly = concept.kind === 'style' || concept.kind === 'season';
    const slots = mainOnly ? (['onepiece', 'top', 'bottom'] as const) : SLOTS;
    const hit = cands.filter((o) => slots.some((s) => o.items[s] && itemMatchesConcept(BY_ID.get(o.items[s]!)!, concept))).length;
    const ok = res.feasibility !== 'full' || hit === cands.length;
    const where = mainOnly ? '메인 의상' : '아이템';
    checks.push({ name: `요청 반영: ${concept.label}`, ok, detail: `${hit}/${cands.length}개 후보의 ${where}에 해당 아이템 포함${res.feasibility !== 'full' ? ' (대안 추천이라 참고용)' : ''}` });
  }

  const reasonBad = cands.filter((o) => {
    const n = sentenceCount(o.reason);
    return n < 1 || n > 2 || o.reason.length > 110;
  }).length;
  checks.push({ name: '추천 이유 길이', ok: reasonBad === 0, detail: reasonBad ? `1~2문장·110자를 넘는 이유 ${reasonBad}개` : '모두 1~2문장으로 짧음' });

  // 추천 이유가 코디에 없는 아이템 이름을 언급하는지 (환각)
  const ghost: string[] = [];
  for (const o of cands) {
    const inOutfit = new Set(idsOf(o.items));
    for (const it of WARDROBES[c.wardrobe]) if (!inOutfit.has(it.id) && it.name.length >= 5 && o.reason.includes(it.name)) ghost.push(`${o.title} → ${it.name}`);
  }
  checks.push({ name: '이유 속 없는 아이템 언급', ok: ghost.length === 0, detail: ghost.length ? ghost.join(', ') : '없음' });

  const layerFail = cands.filter((o) => !buildAvatarLayers(o.items, BY_ID, BASE_URL).ok).length;
  checks.push({ name: '아바타 합성 가능', ok: layerFail === 0, detail: layerFail ? `${layerFail}개는 격자로 대체됨` : '모두 합성 가능' });
  return checks;
}

// ------------------------------------------------------------------ 실행

async function runOnce(c: EvalCase, exclude: string[], env: Record<string, string | undefined>, fetchImpl?: typeof fetch) {
  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...a: unknown[]) => logs.push(a.map(String).join(' '));
  const t0 = Date.now();
  try {
    const out = await handleRecommend(
      { method: 'POST', body: { request: c.request, chips: c.chips, exclude }, authorization: 'Bearer eval', env },
      {
        loadOwnedItems: async () => WARDROBES[c.wardrobe],
        llm: { apiKey: fetchImpl ? 'mock' : (env.OPENAI_API_KEY ?? ''), model: env.OPENAI_MODEL || 'gpt-4.1-mini', fetchImpl },
      },
    );
    return { response: out.body as RecommendResponse, ms: Date.now() - t0, logs };
  } finally {
    console.log = origLog;
  }
}

export async function main(opts: { env: Record<string, string | undefined>; root: string; repeat: number; only: string[]; mock: boolean }) {
  const { env, root, repeat, only, mock } = opts;
  if (!mock && !env.OPENAI_API_KEY) throw new Error('.env.local에 OPENAI_API_KEY가 없습니다.');
  const fetchImpl = mock ? mockOpenAi() : undefined;
  const cases = only.length ? CASES.filter((c) => only.includes(c.id)) : CASES;
  const total = cases.reduce((n, c) => n + (c.rounds ?? 1) * repeat, 0);
  console.log(`추천 품질 점검: 요청 ${cases.length}종 × ${repeat}회 = AI 호출 약 ${total}번 (모델 ${env.OPENAI_MODEL || 'gpt-4.1-mini'}${mock ? ', 가짜 응답 모드' : ''})\n`);

  const results: RunResult[] = [];
  let done = 0;
  for (const c of cases) {
    const concepts = extractConcepts(c.request, c.chips);
    for (let r = 1; r <= repeat; r++) {
      let exclude: string[] = [];
      for (let round = 1; round <= (c.rounds ?? 1); round++) {
        const { response, ms, logs } = await runOnce(c, exclude, env, fetchImpl);
        const checks = autoChecks(c, response, ms, logs, concepts);
        if (c.rounds && response.status === 'ok') {
          const repeated = response.candidates.filter((o) => exclude.includes(o.mainKey)).map((o) => o.mainKey);
          checks.push({ name: '이전 라운드와 중복', ok: repeated.length === 0, detail: repeated.length ? repeated.join(', ') : '없음' });
        }
        results.push({ caseId: c.id, repeat: r, round, request: c.request, chips: c.chips, wardrobe: c.wardrobe, exclude, ms, response, logs, checks });
        done++;
        const fails = checks.filter((k) => !k.ok).length;
        console.log(`[${String(done).padStart(2)}/${total}] ${c.label}${repeat > 1 ? ` #${r}` : ''}${c.rounds ? ` 라운드 ${round}` : ''} — ${(ms / 1000).toFixed(1)}초, ${fails ? `확인 필요 ${fails}건` : '자동 점검 통과'}`);
        if (response.status === 'ok') exclude = [...exclude, ...response.candidates.map((o) => o.mainKey)];
        else break;
      }
    }
  }

  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const dir = resolve(root, 'eval-results');
  mkdirSync(dir, { recursive: true });
  const jsonPath = resolve(dir, `results-${stamp}.json`);
  const htmlPath = resolve(dir, `report-${stamp}.html`);
  writeFileSync(jsonPath, JSON.stringify({ model: env.OPENAI_MODEL || 'gpt-4.1-mini', mock, repeat, results, summary: summarize(results) }, null, 2));
  writeFileSync(htmlPath, renderHtml(results, cases, env.OPENAI_MODEL || 'gpt-4.1-mini', mock));
  const s = summarize(results);
  console.log(`\n응답 시간 평균 ${s.avgSec}초 · 최대 ${s.maxSec}초 · 자동 점검 확인 필요 ${s.failedChecks}건`);
  console.log(`리포트: ${htmlPath}`);
  console.log(`원자료: ${jsonPath}`);
}

// ------------------------------------------------------------------ 요약

function summarize(results: RunResult[]) {
  const times = results.map((r) => r.ms).sort((a, b) => a - b);
  const usage = new Map<string, number>();
  let outfitCount = 0;
  for (const r of results) {
    if (r.response.status !== 'ok') continue;
    for (const o of r.response.candidates) {
      outfitCount++;
      for (const id of idsOf(o.items)) usage.set(id, (usage.get(id) ?? 0) + 1);
    }
  }
  const usageList = ALL_ITEMS.filter(isRecommendable)
    .map((it) => ({ id: it.id, name: it.name, category: it.category, count: usage.get(it.id) ?? 0 }))
    .sort((a, b) => b.count - a.count);
  return {
    runs: results.length,
    okRuns: results.filter((r) => r.response.status === 'ok').length,
    avgSec: (times.reduce((a, b) => a + b, 0) / Math.max(1, times.length) / 1000).toFixed(1),
    p90Sec: ((times[Math.floor(times.length * 0.9)] ?? 0) / 1000).toFixed(1),
    maxSec: ((times.at(-1) ?? 0) / 1000).toFixed(1),
    failedChecks: results.reduce((n, r) => n + r.checks.filter((k) => !k.ok).length, 0),
    outfitCount,
    usage: usageList,
  };
}

// ------------------------------------------------------------------ HTML 리포트

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

function avatarHtml(o: RecommendedOutfit): string {
  const r = buildAvatarLayers(o.items, BY_ID, BASE_URL);
  if (!r.ok) return `<div class="avatar avatar--none">합성 불가</div>`;
  return `<div class="avatar">${r.layers.map((l) => `<img src="${l.url}" style="z-index:${l.order}" alt="">`).join('')}</div>`;
}

function outfitHtml(o: RecommendedOutfit, key: string): string {
  const rows = SLOTS.filter((s) => o.items[s])
    .map((s) => {
      const it = BY_ID.get(o.items[s]!)!;
      return `<li><img src="${it.image_url}" alt=""><span class="slot">${SLOT_LABEL[s]}</span>${esc(it.name)}<span class="id">${it.id}</span></li>`;
    })
    .join('');
  const sc = o.scores;
  return `<div class="cand" data-key="${esc(key)}">
    ${avatarHtml(o)}
    <div class="cand__body">
      <h4>${esc(o.title)}</h4>
      <ul class="items">${rows}</ul>
      <p class="reason">${esc(o.reason)}</p>
      <p class="scores">종합 <b>${o.weighted.toFixed(1)}</b> · 색상 ${sc.color} · 스타일 ${sc.style} · 요청 ${sc.request_fit} · 실루엣 ${sc.silhouette}</p>
      <div class="rate">
        <label><input type="radio" name="${esc(key)}" value="좋음">좋음</label>
        <label><input type="radio" name="${esc(key)}" value="보통">보통</label>
        <label><input type="radio" name="${esc(key)}" value="별로">별로</label>
        <input class="memo" placeholder="메모 (예: 신발이 안 어울림)">
      </div>
    </div>
  </div>`;
}

function renderHtml(results: RunResult[], cases: EvalCase[], model: string, mock: boolean): string {
  const s = summarize(results);
  const sections = cases
    .map((c) => {
      const runs = results.filter((r) => r.caseId === c.id);
      const body = runs
        .map((r) => {
          const head = `${runs.length > 1 ? `#${r.repeat}` : ''}${c.rounds ? ` 라운드 ${r.round}` : ''}`;
          const checks = r.checks.map((k) => `<li class="${k.ok ? 'ok' : 'bad'}">${k.ok ? '✓' : '!'} ${esc(k.name)} — ${esc(k.detail)}</li>`).join('');
          const res = r.response;
          let inner: string;
          if (res.status === 'ok') {
            const note = res.feasibility_note ? `<div class="note">💬 ${esc(res.feasibility_note)}</div>` : '';
            inner = `<p class="meta">강조: ${res.request_focus} · 충족 수준: ${res.feasibility} · 남은 조합 ${res.remaining}개</p>${note}
              <div class="cands">${res.candidates.map((o, i) => outfitHtml(o, `${c.id}|${r.repeat}|${r.round}|${i + 1}|${o.mainKey}`)).join('')}</div>`;
          } else {
            inner = `<div class="note">${esc(res.status === 'exhausted' ? res.message : `${res.code}: ${res.message}`)}</div>`;
          }
          return `<div class="run"><h3>${esc(head || '결과')}</h3><ul class="checks">${checks}</ul>${inner}</div>`;
        })
        .join('');
      const reqText = [c.request && `“${esc(c.request)}”`, c.chips.length && `칩 [${c.chips.join(', ')}]`].filter(Boolean).join(' + ');
      return `<section><h2>${esc(c.label)}</h2><p class="req">${reqText} · 옷장 ${c.wardrobe === 'full' ? '35개 전체' : '5-1 예시 8개'}</p>${body}</section>`;
    })
    .join('');
  const usage = s.usage.map((u) => `<li class="${u.count === 0 ? 'zero' : ''}"><img src="../public/items/${u.id}.png" alt=""><span>${esc(u.name)}</span><b>${u.count}</b></li>`).join('');

  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>Livly Atelier 추천 품질 점검</title><style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo',sans-serif;margin:0;background:#faf7f4;color:#2b2420;line-height:1.5}
  main{max-width:1180px;margin:0 auto;padding:24px}
  h1{font-size:22px;margin:0 0 4px} h2{font-size:18px;margin:0} h3{font-size:14px;margin:12px 0 6px;color:#8a7a70} h4{margin:0 0 6px;font-size:15px}
  .summary{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}
  .stat{background:#fff;border-radius:12px;padding:12px 16px;box-shadow:0 1px 3px #0001}.stat b{display:block;font-size:20px}
  section{background:#fff;border-radius:16px;padding:18px;margin:16px 0;box-shadow:0 1px 3px #0001}
  .req{color:#6b5d55;margin:4px 0 0}.meta{color:#6b5d55;font-size:13px;margin:6px 0}
  .checks{list-style:none;padding:0;margin:0;font-size:13px;columns:2}.checks .ok{color:#4f7a52}.checks .bad{color:#c0392b;font-weight:600}
  .note{background:#fff4f6;border:1px solid #f3c1cc;border-radius:10px;padding:8px 12px;margin:8px 0;font-size:14px}
  .cands{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
  .cand{border:1px solid #eee3dc;border-radius:12px;padding:10px;display:flex;gap:10px}
  .avatar{position:relative;width:110px;height:172px;flex:none;isolation:isolate;background:#f6efe9;border-radius:10px;overflow:hidden}
  .avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
  .avatar--none{display:grid;place-items:center;font-size:12px;color:#999}
  .items{list-style:none;padding:0;margin:0 0 6px;font-size:12px}.items li{display:flex;align-items:center;gap:4px}
  .items img{width:22px;height:22px;object-fit:contain}.slot{color:#a08f84;width:52px;flex:none}.id{color:#bbb;margin-left:auto}
  .reason{font-size:12.5px;margin:0 0 6px}.scores{font-size:12px;color:#6b5d55;margin:0 0 6px}
  .rate{font-size:12px;display:flex;gap:6px;flex-wrap:wrap;align-items:center}.memo{flex:1;min-width:100px;font-size:12px;padding:3px 6px;border:1px solid #ddd;border-radius:6px}
  .usage{list-style:none;padding:0;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;font-size:12px}
  .usage li{display:flex;align-items:center;gap:6px;background:#faf7f4;border-radius:8px;padding:4px 8px}.usage img{width:26px;height:26px;object-fit:contain}
  .usage span{flex:1}.usage .zero{background:#fdecec}
  .bar{position:sticky;top:0;background:#2b2420;color:#fff;padding:10px 24px;display:flex;gap:12px;align-items:center;z-index:999}
  .bar button{background:#f7a8b8;border:0;border-radius:8px;padding:6px 12px;font-weight:600;cursor:pointer}
  </style></head><body>
  <div class="bar"><span id="progress">평가 0개</span><button id="copy">평가 결과 복사</button><span style="opacity:.7;font-size:13px">복사한 내용을 Claude에게 붙여 넣으면 같이 분석할 수 있어요.</span></div>
  <main>
  <h1>Livly Atelier 추천 품질 점검</h1>
  <p class="req">모델 ${esc(model)}${mock ? ' · <b>가짜 응답 모드 (실제 AI 아님)</b>' : ''} · ${new Date().toLocaleString('ko-KR')}</p>
  <div class="summary">
    <div class="stat">실행<b>${s.runs}회</b></div>
    <div class="stat">정상 응답<b>${s.okRuns}회</b></div>
    <div class="stat">응답 시간 평균<b>${s.avgSec}초</b></div>
    <div class="stat">상위 10%<b>${s.p90Sec}초</b></div>
    <div class="stat">최대<b>${s.maxSec}초</b></div>
    <div class="stat">자동 점검 확인 필요<b>${s.failedChecks}건</b></div>
  </div>
  <section><h2>아이템별 추천 횟수</h2><p class="req">전체 추천 코디 ${s.outfitCount}벌 기준. 빨간 칸은 한 번도 추천되지 않은 아이템이에요.</p><ul class="usage">${usage}</ul></section>
  ${sections}
  </main>
  <script>
  const radios=[...document.querySelectorAll('.rate input[type=radio]')];
  const upd=()=>{const n=new Set(radios.filter(r=>r.checked).map(r=>r.name)).size;document.getElementById('progress').textContent='평가 '+n+'개 / '+document.querySelectorAll('.cand').length+'개';};
  radios.forEach(r=>r.addEventListener('change',upd));
  document.getElementById('copy').onclick=async()=>{
    const lines=[...document.querySelectorAll('.cand')].map(c=>{const k=c.dataset.key;const v=c.querySelector('input[type=radio]:checked')?.value;const m=c.querySelector('.memo').value.trim();return v||m?k+' | '+(v||'-')+(m?' | '+m:''):null;}).filter(Boolean);
    const text='[Livly 추천 평가]\\n'+lines.join('\\n');
    try{await navigator.clipboard.writeText(text);alert('복사했어요 ('+lines.length+'개)');}catch{prompt('아래 내용을 복사하세요',text);}
  };
  </script></body></html>`;
}

// ------------------------------------------------------------------ 가짜 응답 (스크립트 동작 확인용, 비용 없음)

function mockOpenAi(): typeof fetch {
  return (async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    const user = String(body.messages?.[1]?.content ?? '');
    const ids = [...user.matchAll(/\b([DTBSHRA]\d{2})\b/g)].map((m) => m[1]);
    const owned = [...new Set(ids)].map((id) => BY_ID.get(id)).filter((x): x is Item => !!x);
    const pick = (cat: string) => {
      const list = owned.filter((it) => it.category === cat);
      return list.length ? list[Math.floor(Math.random() * list.length)].id : null;
    };
    const candidates = Array.from({ length: 5 }, (_, i) => {
      const one = i % 2 === 0 && owned.some((it) => it.category === 'onepiece');
      const items: OutfitItems = {
        onepiece: one ? pick('onepiece') : null,
        top: one ? null : pick('top'),
        bottom: one ? null : pick('bottom'),
        shoes: pick('shoes'),
        head: Math.random() < 0.7 ? pick('head') : null,
        right_hand: Math.random() < 0.4 ? pick('right_hand') : null,
        body: Math.random() < 0.3 ? pick('body') : null,
      };
      const r = () => 5 + Math.floor(Math.random() * 5);
      return {
        title: `가짜 코디 ${i + 1} (${mainKeyOf(items)})`,
        items,
        scores: { color: r(), style: r(), request_fit: r(), silhouette: r() },
        reason: '가짜 응답 모드에서 만든 코디입니다. 실제 AI의 추천 이유가 아닙니다.',
      };
    });
    await new Promise((res) => setTimeout(res, 50));
    const content = JSON.stringify({ request_focus: 'balanced', feasibility: 'full', feasibility_note: null, candidates });
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
}
