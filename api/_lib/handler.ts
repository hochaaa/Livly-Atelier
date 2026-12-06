// 추천 처리 흐름(문서 6-2)과 응답 시간 관리(6-5).
// Vercel 함수(api/recommend.ts)와 로컬 개발 서버(vite.config.ts)가 함께 쓴다.
import { isRecommendable } from '../../shared/catalog.js';
import type { Item, RecommendRequestBody, RecommendResponse, RequestFocus } from '../../shared/types.js';
import { type ConceptStatus, assessFeasibility, mainFitTier, prefilter, rankAndSelect, remainingCombos, validateCandidates, type ValidCandidate } from './engine.js';
import { extractConcepts } from './keywords.js';
import { callLlm, LlmTimeoutError, type LlmConfig, type PromptInput } from './llm.js';

export const SERVER_DEADLINE_MS = 19_000; // 요청 시각부터 19초 (화면 기준 20초 − 네트워크 여유 1초)
const VALIDATION_RESERVE_MS = 500; // 검증·순위 계산 여유
const RETRY_MIN_REMAINING_MS = 8_000; // 재요청은 마감까지 8초 이상 남았을 때만
const MAX_CANDIDATES = 5;
const FINAL_COUNT = 3;
const LIST_COMBOS_WHEN_AT_MOST = 12;

export interface HandlerInput {
  method: string;
  body: unknown;
  authorization?: string | null;
  env: Record<string, string | undefined>;
}

export interface HandlerOutput {
  status: number;
  body: RecommendResponse | { ok: true };
}

export interface Deps {
  loadOwnedItems: (token: string) => Promise<Item[]>;
  llm: LlmConfig;
  now?: () => number;
}

export function defaultDeps(env: Record<string, string | undefined>): Deps {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
  return {
    llm: { apiKey: env.OPENAI_API_KEY ?? '', model: env.OPENAI_MODEL || 'gpt-4.1-mini' },
    loadOwnedItems: async (token) => {
      if (!url || !anon) throw new Error('SUPABASE_URL / SUPABASE_ANON_KEY 환경 변수가 없습니다.');
      // 사용자 토큰으로 Supabase REST API를 직접 조회 → RLS가 본인 보유 아이템만 돌려준다.
      // (supabase-js는 Node 22 미만에서 WebSocket이 없어 초기화에 실패하므로 서버에서는 fetch만 사용)
      const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/user_items?select=item:items(*)`, {
        headers: { apikey: anon, Authorization: `Bearer ${token}`, Accept: 'application/json' },
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        throw Object.assign(new Error(`Supabase ${res.status}: ${detail.slice(0, 200)}`), { auth: res.status === 401 });
      }
      const rows = (await res.json()) as { item: Item | null }[];
      return rows.map((r) => r.item).filter((it): it is Item => !!it);
    },
  };
}

function parseBody(body: unknown): RecommendRequestBody | null {
  const b = (typeof body === 'string' ? safeJson(body) : body) as Partial<RecommendRequestBody> | null;
  if (!b || typeof b !== 'object') return null;
  const request = typeof b.request === 'string' ? b.request.slice(0, 300) : '';
  const chips = Array.isArray(b.chips) ? b.chips.filter((c): c is string => typeof c === 'string').slice(0, 10) : [];
  const exclude = Array.isArray(b.exclude) ? b.exclude.filter((c): c is string => typeof c === 'string').slice(0, 500) : [];
  if (!request.trim() && chips.length === 0) return null;
  return { request, chips, exclude };
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

const err = (status: number, code: Extract<RecommendResponse, { status: 'error' }>['code'], message: string): HandlerOutput => ({
  status,
  body: { status: 'error', code, message },
});

export async function handleRecommend(input: HandlerInput, deps: Deps = defaultDeps(input.env)): Promise<HandlerOutput> {
  const now = deps.now ?? Date.now;
  const start = now();
  const deadline = start + SERVER_DEADLINE_MS;

  // 콜드 스타트 줄이기용 예열 요청 (문서 6-5)
  if (input.method === 'GET') return { status: 200, body: { ok: true } };
  if (input.method !== 'POST') return err(405, 'bad_request', 'POST만 지원합니다.');

  const token = input.authorization?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return err(401, 'unauthorized', '로그인이 필요해요.');
  if (!deps.llm.apiKey) {
    console.error('[recommend] OPENAI_API_KEY가 설정되지 않음');
    return err(500, 'server', '지금은 추천을 만들 수 없어요. 잠시 후 다시 시도해 주세요.');
  }

  const body = parseBody(input.body);
  if (!body) return err(400, 'bad_request', '원하는 스타일을 입력하거나 키워드를 골라 주세요.');

  // 1) 보유 아이템 — 추천 제외 아이템(변신 의상 등)은 이후 모든 단계에서 뺀다
  let owned: Item[];
  try {
    owned = (await deps.loadOwnedItems(token)).filter(isRecommendable);
  } catch (e) {
    const isAuth = (e as { auth?: boolean }).auth;
    if (isAuth) return err(401, 'unauthorized', '로그인이 만료됐어요. 다시 로그인해 주세요.');
    console.error('[recommend] 보유 아이템 조회 실패:', (e as Error).message);
    return err(500, 'server', '옷장 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  // 2) 메인 조합 소진 확인 (5-2 ⑤)
  const remaining = remainingCombos(owned, body.exclude);
  if (remaining.length === 0) {
    return { status: 200, body: { status: 'exhausted', message: '가진 의상으로 만들 수 있는 조합을 모두 보여드렸어요' } };
  }
  const count = Math.min(MAX_CANDIDATES, remaining.length);
  const need = Math.min(FINAL_COUNT, remaining.length);

  // 3) 요청 키워드 → 충족 수준 (5-2 ⑥)
  const concepts = extractConcepts(body.request, body.chips);
  const feas = assessFeasibility(owned, concepts);
  const pointConcept = feas.statuses.find((s) => s.concept.kind === 'point');
  const requirePoint = !!pointConcept && pointConcept.level !== 'none';

  // 4) 사전 필터링 (6-3)
  const forLlm = prefilter(owned, concepts);
  const forLlmCombos = new Set(remainingCombos(forLlm, body.exclude));
  const availableCombos = forLlmCombos.size <= LIST_COMBOS_WHEN_AT_MOST ? [...forLlmCombos] : null;

  const basePrompt: PromptInput = {
    request: body.request,
    chipLabels: concepts.filter((c) => body.chips.includes(c.id)).map((c) => c.label),
    items: forLlm,
    feasibility: feas.level,
    statuses: feas.statuses,
    exclude: body.exclude,
    count: Math.min(count, Math.max(1, forLlmCombos.size)),
    availableCombos,
    requirePoint,
  };

  // 5) OpenAI 호출 — 타임아웃은 "마감까지 남은 시간 − 0.5초"
  let focus: RequestFocus = 'balanced';
  let note: string | null = null;
  let valid: ValidCandidate[] = [];
  let errors: string[] = [];
  const log = (msg: string) => console.log(`[recommend] +${now() - start}ms ${msg}`);
  log(`보유 아이템 ${owned.length}개 조회 완료, 후보 ${basePrompt.count}개 요청 (모델 ${deps.llm.model})`);
  try {
    const out = await callLlm(deps.llm, basePrompt, deadline - now() - VALIDATION_RESERVE_MS);
    focus = out.request_focus ?? 'balanced';
    note = out.feasibility_note ?? null;
    ({ valid, errors } = validateCandidates(out.candidates ?? [], owned, { exclude: body.exclude, requirePoint }));
    log(`1차 응답: 유효 ${valid.length}개${errors.length ? `, 탈락 ${errors.length}개` : ''}`);
  } catch (e) {
    log(`1차 호출 실패: ${(e as Error).message}`);
    if (e instanceof LlmTimeoutError) return err(504, 'timeout', '추천이 지연되고 있어요. 다시 시도해 주세요.');
    console.error('[recommend] AI 호출 실패:', (e as Error).message); // 자세한 원인은 서버 로그에만 남긴다
    return err(502, 'server', '추천을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
  }

  // 6) 재요청 — 유효 후보 부족 + 마감까지 8초 이상 남았을 때 1회, 부족한 개수만
  if (valid.length < need && deadline - now() >= RETRY_MIN_REMAINING_MS) {
    const taken = valid.map((v) => v.mainKey);
    const exclude2 = [...body.exclude, ...taken];
    const left = [...forLlmCombos].filter((k) => !taken.includes(k));
    if (left.length > 0) {
      try {
        const out2 = await callLlm(
          deps.llm,
          {
            ...basePrompt,
            exclude: exclude2,
            count: Math.min(need - valid.length, left.length),
            availableCombos: left.length <= LIST_COMBOS_WHEN_AT_MOST ? left : null,
            retryErrors: errors.length ? errors : ['후보 수가 부족했습니다.'],
          },
          deadline - now() - VALIDATION_RESERVE_MS,
        );
        const r2 = validateCandidates(out2.candidates ?? [], owned, { exclude: exclude2, requirePoint });
        valid = [...valid, ...r2.valid];
        note ??= out2.feasibility_note ?? null;
        log(`재요청 응답: 유효 ${r2.valid.length}개 추가`);
      } catch (e) {
        // 재요청이 시간 안에 안 끝나면 첫 번째 호출의 유효 후보만 보여준다.
        log(`재요청 실패: ${(e as Error).message}`);
      }
    }
  }

  if (valid.length === 0) return err(502, 'no_valid', '추천을 만들지 못했어요. 다시 시도해 주세요.');

  // 7) 가중합 + 다양성 (5-2 ④⑤)
  const candidates = rankAndSelect(valid, focus, FINAL_COUNT, (c) => mainFitTier(c, owned, concepts));
  log(`완료: 최종 ${candidates.length}개`);
  if (feas.level === 'full') note = null;
  else note ??= fallbackNote(feas.statuses.filter((s) => s.level !== 'full'), feas.level);

  return {
    status: 200,
    body: {
      status: 'ok',
      request_focus: focus,
      feasibility: feas.level,
      feasibility_note: note,
      candidates,
      remaining: remaining.length - candidates.length,
      elapsed_ms: now() - start,
    },
  };
}

function fallbackNote(statuses: ConceptStatus[], level: 'partial' | 'none'): string {
  const what = statuses.map((s) => s.concept.label).join(', ');
  if (level === 'partial' && statuses.every((s) => s.accentOnly || s.level === 'none')) {
    return `${what} 색은 일부 액세서리에 살짝 들어간 정도라 잘 드러나지 않아요. 대신 ${what}이(가) 주는 분위기를 살린 코디를 골라 봤어요!`;
  }
  return level === 'none'
    ? `가지고 계신 의상 중에는 ${what} 느낌의 아이템이 없어서 그대로는 추천할 수 없었어요. 대신 비슷한 분위기의 코디를 골라 봤어요!`
    : `${what} 아이템은 신발이나 액세서리에만 있어서, 포인트로 살린 코디를 추천해 드릴게요!`;
}
