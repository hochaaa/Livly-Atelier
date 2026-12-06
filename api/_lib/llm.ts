// OpenAI 호출: 프롬프트(문서 5-3) + Structured Outputs 스키마 + 타임아웃.
import { SLOTS, SLOT_LABEL } from '../../shared/catalog.js';
import type { Feasibility, Item, RequestFocus } from '../../shared/types.js';
import type { ConceptStatus, RawCandidate } from './engine.js';

export const SYSTEM_PROMPT = `당신은 리블리 아일랜드 사용자의 보유 의상만으로 코디를 추천하는 전문 AI 패션 스타일리스트입니다.

[규칙]
1. items에 있는 id만 사용하세요. 목록에 없는 아이템은 절대 사용하지 마세요.
2. 코디는 "원피스 1개" 또는 "상의 1개 + 하의 1개"로 구성하세요. 원피스와 상의·하의를 함께 사용하지 마세요. 상의만 있거나 하의만 있는 코디는 안 됩니다.
3. 각 카테고리에서는 최대 1개만 사용하세요. 신발과 액세서리는 코디에 어울릴 때만 추가하세요.
4. 코디 후보를 count개 생성하세요. 후보끼리 메인 의상 구성(원피스, 또는 상의+하의)이 서로 달라야 하고, exclude에 있는 메인 조합은 제외하세요. available_main_combos가 주어지면 반드시 그 안에서 고르세요.
5. 같은 색상이나 비슷한 태그끼리만 조합하지 말고, 색상 간 조화(명도·채도·대비, 무채색으로 균형, 포인트 컬러)와 전체 스타일의 완성도를 종합적으로 고려하세요. 서로 다른 색상이나 테마라도 전체 분위기가 조화롭다면 적극적으로 조합하세요. 개별 아이템의 유사성보다 전체 코디의 완성도를 우선하세요.
6. 각 후보를 color(색상 조화), style(스타일&무드 조화), request_fit(사용자 요청 적합도), silhouette(실루엣 및 패턴의 균형) 4개 항목으로 1~10점 정수로 평가하세요. 점수를 합산하거나 순위를 매기지는 마세요.
7. 사용자 요청이 색상을 강조하면 "color", 스타일·분위기를 강조하면 "style", 그 외에는 "balanced"로 request_focus를 판단하세요.
8. feasibility가 partial이나 none이면, feasibility_note에 요청대로 추천하기 어려운 이유를 사용자에게 친근한 해요체로 1~2문장 설명하세요. 그리고 (1) 요청한 색상이나 스타일이 주는 분위기를 살린 코디, (2) 인접한 색상 계열을 활용한 코디 순서로 대안 코디를 추천하세요. feasibility가 full이면 feasibility_note는 null로 두세요.
9. require_point가 true이면 모든 후보에 '포인트' 또는 '유니크' 태그 아이템을 1개 이상 포함하세요.
10. title은 짧고 귀여운 코디명으로 쓰세요. reason은 해요체 1~2문장, 전체 80자 안팎으로 짧게 쓰세요. 핵심 아이템 2~3개가 어떻게 어울리는지만 말하고, 모든 아이템을 나열하지 마세요.
   reason은 "~가 어울려요"처럼 설명만 하지 말고, 친구가 옆에서 말을 걸듯 생동감 있게 쓰세요. 예를 들어 이 코디가 빛나는 날이나 상황을 떠올리게 하거나("선선한 가을 산책 날에 딱이에요", "친구 생일 파티에서 눈에 띌 거예요"), 가볍게 공감을 구하는 질문으로 끝내세요("레드 리본이 포인트라 더 러블리하지 않나요?"). 상황은 요청한 분위기와 맞는 것으로만 고르세요.
   후보끼리 reason의 문장 끝을 서로 다르게 하세요(질문형, 상황 제안형, 감탄형 등을 섞기). 같은 표현을 반복하지 마세요.
   reason에서 아이템은 전체 이름 대신 '색 + 종류'로 짧게 부르세요. 예: '빅 버튼 크림 원피스' → '크림색 원피스', '브라운 레이스업 부츠' → '브라운 부츠', '시스루 브라운 빅 리본' → '브라운 리본', '사과 크로스백' → '사과 가방'. 아이템 id는 쓰지 마세요.
   title과 reason에는 그 후보의 items에 실제로 넣은 아이템만 언급하세요.
11. 요청 키워드가 여러 개면(예: "귀엽고 빈티지한") 각 후보의 메인 의상이 모든 키워드를 함께 만족해야 해요. 키워드 하나만 맞는 후보는 만들지 마세요.
12. '코스튬' 태그 아이템은 요청이 귀여운·장난스러운·유니크·코스튬·포인트·파티처럼 재미있는 분위기만 원할 때 사용하세요. 요청에 빈티지·클래식·가을·고딕·우아한·단정한·스트릿 같은 키워드가 하나라도 있으면 코스튬 아이템은 메인 의상으로 쓰지 마세요.
13. 신발과 액세서리도 요청한 분위기에 맞을 때만 넣고, 어울리는 것이 없으면 비워 두세요. 후보끼리 같은 액세서리를 되도록 반복하지 마세요.
14. request_analysis에 '해석 기준'이 있으면 그 기준을 우선해서 판단하세요.`;

export interface PromptInput {
  request: string;
  chipLabels: string[];
  items: Item[];
  feasibility: Feasibility;
  statuses: ConceptStatus[];
  exclude: string[];
  count: number;
  availableCombos: string[] | null;
  requirePoint: boolean;
  /** 재요청일 때 이전 응답의 문제 */
  retryErrors?: string[];
}

export function buildUserPrompt(p: PromptInput): string {
  const items = p.items.map((it) => ({
    id: it.id,
    name: it.name,
    category: SLOT_LABEL[it.category],
    colors: it.colors,
    color_families: it.color_families,
    tags: it.tags,
  }));
  const requestText = [p.request.trim(), p.chipLabels.length ? `선택한 키워드: ${p.chipLabels.join(', ')}` : '']
    .filter(Boolean)
    .join('\n');
  const analysis = p.statuses.map((s) => {
    const where =
      s.level === 'full'
        ? `메인 의상에 있음(${s.mainMatches.join(', ')})`
        : s.level === 'partial'
          ? `신발·액세서리에만 있음(${s.otherMatches.join(', ')})`
          : '보유 아이템에 없음';
    const accent = s.accentOnly
      ? ` — 이 색은 아이템에 보조 색으로 살짝 들어간 정도라 실제로는 잘 드러나지 않아요. 이 아이템들을 억지로 넣지 말고(넣더라도 후보 1개까지만), 요청 색이 주는 분위기와 인접 색상을 살린 대안을 우선하세요. feasibility_note에도 '살짝 들어간 정도'라고 솔직하게 쓰세요.`
      : '';
    const hint = s.concept.hint ? ` / 해석 기준: ${s.concept.hint}` : '';
    return `- ${s.concept.label}: ${where}${accent}${hint}`;
  });

  const payload = {
    request: requestText || '어울리는 코디를 추천해 줘',
    feasibility: p.feasibility,
    request_analysis: analysis.length ? analysis : ['사전에 없는 표현이에요. 요청을 직접 해석하세요.'],
    count: p.count,
    exclude: p.exclude,
    available_main_combos: p.availableCombos,
    require_point: p.requirePoint,
    items,
  };

  let text = `다음 입력으로 코디 후보를 추천하세요.\n\n${JSON.stringify(payload, null, 1)}`;
  if (p.retryErrors?.length) {
    text += `\n\n[재요청] 이전 응답에 다음 문제가 있었습니다. 같은 실수를 하지 말고 새 후보 ${p.count}개만 생성하세요.\n${p.retryErrors.map((e) => `- ${e}`).join('\n')}`;
  }
  return text;
}

/** 보유 아이템 id를 슬롯별 enum으로 묶어, 모델이 목록 밖의 id나 다른 카테고리 id를 쓰지 못하게 한다. */
export function buildResponseSchema(items: Item[]) {
  const slotProps: Record<string, unknown> = {};
  for (const slot of SLOTS) {
    const ids = items.filter((it) => it.category === slot).map((it) => it.id);
    slotProps[slot] = ids.length
      ? { anyOf: [{ type: 'string', enum: ids }, { type: 'null' }], description: SLOT_LABEL[slot] }
      : { type: 'null', description: `${SLOT_LABEL[slot]} (보유 없음)` };
  }
  const score = { type: 'integer', description: '1~10점' };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['request_focus', 'feasibility_note', 'candidates'],
    properties: {
      request_focus: { type: 'string', enum: ['color', 'style', 'balanced'] },
      feasibility_note: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      candidates: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          // 생성 순서 = 속성 순서. 아이템을 먼저 고르고 그다음 이유·이름을 쓰게 해서,
          // 이름을 먼저 지어 놓고 다른 아이템을 고르는 불일치(예: '크림' 코디명에 초록 나뭇잎 의상)를 막는다.
          required: ['items', 'scores', 'reason', 'title'],
          properties: {
            items: { type: 'object', additionalProperties: false, required: [...SLOTS], properties: slotProps },
            scores: {
              type: 'object',
              additionalProperties: false,
              required: ['color', 'style', 'request_fit', 'silhouette'],
              properties: { color: score, style: score, request_fit: score, silhouette: score },
            },
            reason: { type: 'string' },
            title: { type: 'string' },
          },
        },
      },
    },
  };
}

export interface LlmOutput {
  request_focus: RequestFocus;
  feasibility_note: string | null;
  candidates: RawCandidate[];
}

export class LlmTimeoutError extends Error {
  constructor() {
    super('OpenAI 응답 시간 초과');
  }
}

export interface LlmConfig {
  apiKey: string;
  model: string;
  fetchImpl?: typeof fetch;
}

export async function callLlm(cfg: LlmConfig, prompt: PromptInput, timeoutMs: number): Promise<LlmOutput> {
  if (timeoutMs <= 0) throw new LlmTimeoutError();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const isReasoning = /^(o\d|gpt-5)/.test(cfg.model);
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(prompt) },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'outfit_recommendations', strict: true, schema: buildResponseSchema(prompt.items) },
    },
    max_completion_tokens: isReasoning ? 4000 : 2000,
  };
  if (!isReasoning) body.temperature = 0.8;
  else body.reasoning_effort = 'low';

  try {
    const res = await (cfg.fetchImpl ?? fetch)('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new Error(`OpenAI ${res.status}: ${detail.slice(0, 300)}`);
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string; refusal?: string } }[] };
    const msg = data.choices?.[0]?.message;
    if (!msg?.content) throw new Error(`OpenAI 응답이 비어 있음${msg?.refusal ? `: ${msg.refusal}` : ''}`);
    return JSON.parse(msg.content) as LlmOutput;
  } catch (e) {
    if (controller.signal.aborted) throw new LlmTimeoutError();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
