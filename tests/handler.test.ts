import { describe, expect, it } from 'vitest';
import { CATALOG, SAMPLE8_IDS, colorFamiliesOf } from '../shared/catalog';
import type { Item } from '../shared/types';
import { handleRecommend, type Deps } from '../api/_lib/handler';

const toItem = (c: (typeof CATALOG)[number]): Item => ({ ...c, color_families: colorFamiliesOf(c.colors), image_url: null, layer_url: null });
const SAMPLE8 = CATALOG.map(toItem).filter((it) => SAMPLE8_IDS.includes(it.id));

const cand = (top: string, bottom: string, extra: Record<string, string> = {}) => ({
  title: `${top}+${bottom}`,
  items: { onepiece: null, top, bottom, shoes: null, head: null, right_hand: null, body: null, ...extra },
  scores: { color: 8, style: 8, request_fit: 8, silhouette: 8 },
  reason: '이유',
});

/** 가짜 시계 + 가짜 OpenAI. responses[i]는 i번째 호출의 (지연 ms, 후보) */
function makeDeps(responses: { delay: number; candidates: unknown[]; note?: string | null }[]) {
  let t = 0;
  const calls: { body: any; timeoutMs: number }[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const r = responses[calls.length];
    const body = JSON.parse(init.body as string);
    calls.push({ body, timeoutMs: 0 });
    // 타임아웃보다 오래 걸리면 abort를 흉내 낸다
    const signal = init.signal as AbortSignal;
    t += r.delay;
    await new Promise((res) => setTimeout(res, 0));
    if (signal.aborted) throw new DOMException('aborted', 'AbortError');
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify({ request_focus: 'style', feasibility_note: r.note ?? null, candidates: r.candidates }) } }],
      }),
    );
  }) as unknown as typeof fetch;
  const deps: Deps = {
    loadOwnedItems: async () => SAMPLE8,
    llm: { apiKey: 'test', model: 'gpt-4.1-mini', fetchImpl },
    now: () => t,
  };
  return { deps, calls, advance: (ms: number) => (t += ms) };
}

const post = (body: unknown) => ({ method: 'POST', body, authorization: 'Bearer x', env: {} });

describe('handleRecommend', () => {
  it('정상: 3개 선택, 남은 조합 수 반환', async () => {
    const { deps, calls } = makeDeps([{ delay: 3000, candidates: [cand('T05', 'B06'), cand('T03', 'B04'), cand('T03', 'B06'), cand('T05', 'B04')] }]);
    const out = await handleRecommend(post({ request: '귀여운 빈티지', chips: [], exclude: [] }), deps);
    expect(out.status).toBe(200);
    const body = out.body as any;
    expect(body.status).toBe('ok');
    expect(body.candidates).toHaveLength(3);
    expect(body.remaining).toBe(1);
    expect(calls[0].body.response_format.json_schema.strict).toBe(true);
    // 8개 옷장은 메인 조합 4개 → count 4
    expect(calls[0].body.messages[1].content).toContain('"count": 4');
  });

  it('소진: 남은 조합이 없으면 AI를 부르지 않는다', async () => {
    const { deps, calls } = makeDeps([]);
    const out = await handleRecommend(post({ request: '귀여운', chips: [], exclude: ['T03+B04', 'T03+B06', 'T05+B04', 'T05+B06'] }), deps);
    expect((out.body as any).status).toBe('exhausted');
    expect(calls).toHaveLength(0);
  });

  it('유효 후보가 부족하고 8초 이상 남으면 부족한 개수만 재요청', async () => {
    const { deps, calls } = makeDeps([
      { delay: 2000, candidates: [cand('T05', 'B06'), cand('T01', 'B06')] }, // T01은 미보유
      { delay: 1500, candidates: [cand('T03', 'B04'), cand('T03', 'B06')] },
    ]);
    const out = await handleRecommend(post({ request: '귀여운', chips: [], exclude: [] }), deps);
    expect(calls).toHaveLength(2);
    expect(calls[1].body.messages[1].content).toContain('"count": 2');
    expect(calls[1].body.messages[1].content).toContain('[재요청]');
    expect((out.body as any).candidates).toHaveLength(3);
  });

  it('남은 시간이 8초 미만이면 재요청하지 않고 유효 후보만', async () => {
    const { deps, calls } = makeDeps([{ delay: 12000, candidates: [cand('T05', 'B06')] }]);
    const out = await handleRecommend(post({ request: '귀여운', chips: [], exclude: [] }), deps);
    expect(calls).toHaveLength(1);
    expect((out.body as any).candidates).toHaveLength(1);
  });

  it('첫 호출 타임아웃은 마감 − 0.5초', async () => {
    const { deps } = makeDeps([{ delay: 0, candidates: [cand('T05', 'B06')] }]);
    // DB 조회 후 시계가 8.6초면 남은 시간 − 0.5초 ≤ 0 → OpenAI를 부르지 않고 timeout 응답
    let t = 0;
    const out = await handleRecommend(post({ request: '귀여운', chips: [], exclude: [] }), {
      ...deps,
      loadOwnedItems: async () => {
        t = 18600;
        return SAMPLE8;
      },
      now: () => t,
    });
    expect(out.status).toBe(504);
    expect((out.body as any).code).toBe('timeout');
  });

  it('핑크 요청(8개 옷장)은 none + 안내 문구', async () => {
    const { deps } = makeDeps([{ delay: 2000, candidates: [cand('T05', 'B06', { head: 'H04', body: 'A01' })], note: '핑크 아이템이 없어요.' }]);
    const out = await handleRecommend(post({ request: '핑크색 코디 추천해 줘!', chips: [], exclude: [] }), deps);
    const body = out.body as any;
    expect(body.feasibility).toBe('none');
    expect(body.feasibility_note).toBe('핑크 아이템이 없어요.');
  });

  it('추천 제외 아이템(recommendable=false)은 AI에 전달되지 않고, 응답에 섞여도 걸러진다', async () => {
    // 예: 착용 시 아바타가 바뀌는 변신 의상. 여기서는 D05를 추천 제외로 표시해 시험한다.
    const FULL = CATALOG.map(toItem).map((it) => (it.id === 'D05' ? { ...it, recommendable: false } : it));
    const { deps, calls } = makeDeps([
      {
        delay: 2000,
        candidates: [
          { ...cand('T05', 'B06'), items: { ...cand('T05', 'B06').items, top: null, bottom: null, onepiece: 'D05' } },
          cand('T05', 'B06'),
          cand('T03', 'B04'),
          cand('T04', 'B03'),
        ],
      },
    ]);
    const out = await handleRecommend(post({ request: '귀여운 빈티지', chips: [], exclude: [] }), { ...deps, loadOwnedItems: async () => FULL });
    const prompt = calls[0].body.messages[1].content as string;
    expect(prompt).not.toContain('"D05"');
    const schemaOnepiece = calls[0].body.response_format.json_schema.schema.properties.candidates.items.properties.items.properties.onepiece;
    expect(schemaOnepiece.anyOf[0].enum).not.toContain('D05');
    const ids = (out.body as any).candidates.map((c: any) => c.items.onepiece);
    expect(ids).not.toContain('D05');
    expect((out.body as any).candidates).toHaveLength(3);
  });

  it('입력 없음/토큰 없음/GET 예열', async () => {
    const { deps } = makeDeps([]);
    expect((await handleRecommend(post({ request: '  ', chips: [], exclude: [] }), deps)).status).toBe(400);
    expect((await handleRecommend({ ...post({ request: 'a', chips: [], exclude: [] }), authorization: null }, deps)).status).toBe(401);
    expect((await handleRecommend({ method: 'GET', body: null, env: {} }, deps)).status).toBe(200);
  });
});
