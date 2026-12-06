import { describe, expect, it } from 'vitest';
import { CATALOG, SAMPLE8_IDS, colorFamiliesOf } from '../shared/catalog';
import type { Item } from '../shared/types';
import { allMainCombos, assessFeasibility, mainFitTier, prefilter, rankAndSelect, remainingCombos, validateCandidates, weightedScore } from '../api/_lib/engine';
import { extractConcepts } from '../api/_lib/keywords';
import { buildResponseSchema } from '../api/_lib/llm';

const toItem = (c: (typeof CATALOG)[number]): Item => ({ ...c, color_families: colorFamiliesOf(c.colors), image_url: null, layer_url: null });
const FULL = CATALOG.map(toItem);
const SAMPLE8 = FULL.filter((it) => SAMPLE8_IDS.includes(it.id));

describe('키워드 추출', () => {
  it('칩과 자연어를 함께 개념으로 바꾼다', () => {
    const ids = extractConcepts('내가 가진 의상으로 귀엽고 빈티지한 느낌의 코디를 추천해 줘!', []).map((c) => c.id);
    expect(ids).toContain('cute');
    expect(ids).toContain('vintage');
  });
  it('사전에 없는 요청은 빈 배열', () => {
    expect(extractConcepts('파티룩', [])).toEqual([]);
  });
  it('분홍/핑크와 가을가을한을 인식한다', () => {
    expect(extractConcepts('분홍색 코디', []).map((c) => c.id)).toContain('c_pink');
    expect(extractConcepts('가을가을한 느낌', []).map((c) => c.id)).toContain('autumn');
  });
});

describe('충족 수준 (5-2 ⑥, 5-6 예시)', () => {
  const pink = extractConcepts('핑크색 코디 추천해 줘!', []);
  it('8개 옷장에서 핑크는 none', () => {
    expect(assessFeasibility(SAMPLE8, pink).level).toBe('none');
  });
  it('36개 옷장에서 핑크는 액세서리에만 있어 partial (H03, R02)', () => {
    const r = assessFeasibility(FULL, pink);
    expect(r.level).toBe('partial');
    expect(r.statuses[0].otherMatches.sort()).toEqual(['H03', 'R02']);
  });
  it('사전에 없는 요청은 full', () => {
    expect(assessFeasibility(SAMPLE8, extractConcepts('바다 느낌', [])).level).toBe('full');
  });
  it('고딕은 36개에선 full, 8개에선 none', () => {
    const g = extractConcepts('고딕', []);
    expect(assessFeasibility(FULL, g).level).toBe('full');
    expect(assessFeasibility(SAMPLE8, g).level).toBe('none');
  });
  it('일부만 충족하면 partial', () => {
    expect(assessFeasibility(SAMPLE8, extractConcepts('핑크 빈티지', [])).level).toBe('partial');
  });
});

describe('메인 조합과 소진 (5-2 ⑤)', () => {
  it('35개 옷장: 원피스 6 + 상의 7×하의 8 = 62', () => {
    expect(allMainCombos(FULL)).toHaveLength(62);
  });
  it('8개 옷장은 4개, 제외 후 남은 조합 계산', () => {
    expect(allMainCombos(SAMPLE8)).toHaveLength(4);
    expect(remainingCombos(SAMPLE8, ['T03+B04', 'T05+B06', 'T03+B06'])).toEqual(['T05+B04']);
    expect(remainingCombos(SAMPLE8, allMainCombos(SAMPLE8))).toEqual([]);
  });
});

describe('사전 필터링 (6-3)', () => {
  it('60개 이하면 전체 전달', () => {
    expect(prefilter(FULL, [])).toHaveLength(35);
  });
  it('60개 초과면 카테고리별 상한 + 낮은 관련도 2개', () => {
    const many: Item[] = [];
    for (let i = 0; i < 3; i++) for (const it of FULL) many.push({ ...it, id: `${it.id}_${i}` });
    const out = prefilter(many, extractConcepts('귀여운', []), () => 0.5);
    const tops = out.filter((it) => it.category === 'top');
    expect(tops).toHaveLength(7);
    expect(out.length).toBeLessThan(many.length);
  });
});

describe('검증 (6-4)', () => {
  const base = { scores: { color: 8, style: 8, request_fit: 8, silhouette: 8 }, reason: 'r', title: 't' };
  it('보유하지 않은 아이템, 원피스+상의, 상의만, 제외 조합, 중복을 거른다', () => {
    const { valid, errors } = validateCandidates(
      [
        { ...base, items: { top: 'T05', bottom: 'B06', shoes: 'S01' } },
        { ...base, items: { top: 'T01', bottom: 'B06' } }, // 8개 옷장에 T01 없음
        { ...base, items: { onepiece: 'D07', top: 'T05' } },
        { ...base, items: { top: 'T03' } },
        { ...base, items: { top: 'T03', bottom: 'B04' } }, // 제외 목록
        { ...base, items: { top: 'T05', bottom: 'B06' } }, // 중복
        { ...base, items: { top: 'B04', bottom: 'T03' } }, // 슬롯 뒤바뀜
      ],
      SAMPLE8,
      { exclude: ['T03+B04'], requirePoint: false },
    );
    expect(valid.map((v) => v.mainKey)).toEqual(['T05+B06']);
    expect(errors).toHaveLength(6);
  });
  it('포인트 칩이면 포인트/유니크 아이템이 꼭 있어야 한다', () => {
    const r = validateCandidates(
      [
        { ...base, items: { top: 'T03', bottom: 'B04' } },
        { ...base, items: { top: 'T03', bottom: 'B06', head: 'H04' } },
      ],
      SAMPLE8,
      { exclude: [], requirePoint: true },
    );
    expect(r.valid.map((v) => v.mainKey)).toEqual(['T03+B06']);
  });
});

describe('가중합과 다양성 (5-2 ④⑤)', () => {
  it('프리셋 가중치', () => {
    const s = { color: 10, style: 0, request_fit: 0, silhouette: 0 };
    expect(weightedScore(s, 'balanced')).toBe(2.5);
    expect(weightedScore(s, 'color')).toBe(4);
    expect(weightedScore(s, 'style')).toBe(2);
  });
  it('겹치지 않는 후보를 우선 고르고, 부족하면 완화', () => {
    const mk = (top: string, bottom: string, sc: number) => ({
      title: `${top}+${bottom}`,
      items: { onepiece: null, top, bottom, shoes: null, head: null, right_hand: null, body: null },
      scores: { color: sc, style: sc, request_fit: sc, silhouette: sc },
      reason: '',
      mainKey: `${top}+${bottom}`,
    });
    const picked = rankAndSelect([mk('T05', 'B06', 9), mk('T05', 'B04', 8), mk('T03', 'B04', 7), mk('T03', 'B06', 6)], 'balanced');
    expect(picked.map((p) => p.mainKey)).toEqual(['T05+B06', 'T05+B04', 'T03+B04']);
    // 1순위 선택 후 T05/B06과 안 겹치는 건 T03+B04뿐 → 엄격 단계에서 2개, 완화 단계에서 T05+B04 추가
  });
});

describe('Structured Outputs 스키마', () => {
  it('슬롯별 보유 id만 enum으로 허용', () => {
    const schema = buildResponseSchema(SAMPLE8) as any;
    const slots = schema.properties.candidates.items.properties.items.properties;
    expect(slots.top.anyOf[0].enum).toEqual(['T03', 'T05']);
    expect(slots.onepiece).toEqual({ type: 'null', description: '원피스 (보유 없음)' });
  });
});

describe('품질 점검 반영 (12/5)', () => {
  const byId = new Map(FULL.map((it) => [it.id, it]));
  const outfit = (ids: Partial<Record<string, string>>) => ({
    onepiece: null, top: null, bottom: null, shoes: null, head: null, right_hand: null, body: null, ...ids,
  }) as any;

  it('가을 느낌: 오렌지 캐릭터 슈트(D03)는 가을 아이템이 아니고, 크림 원피스(D04)·고딕 코트(D01)는 맞다', () => {
    const autumn = extractConcepts('', ['autumn']);
    expect(mainFitTier({ items: outfit({ onepiece: 'D03' }) }, FULL, autumn)).toBe(0);
    expect(mainFitTier({ items: outfit({ onepiece: 'D04' }) }, FULL, autumn)).toBe(1);
    expect(mainFitTier({ items: outfit({ onepiece: 'D01' }) }, FULL, autumn)).toBe(1);
  });

  it('핑크: 35개 옷장은 partial이고, 보조 색으로만 들어 있어 accentOnly', () => {
    const r = assessFeasibility(FULL, extractConcepts('핑크색 코디', []));
    expect(r.level).toBe('partial');
    expect(r.statuses[0].accentOnly).toBe(true);
    // 빨강은 주색으로 가진 아이템이 있으므로 accentOnly가 아니다
    expect(assessFeasibility(FULL, extractConcepts('빨간 코디', [])).statuses[0].accentOnly).toBe(false);
  });

  it('바다/시원한 요청: 청량한은 블루·화이트 메인 의상이 있어 full', () => {
    expect(assessFeasibility(FULL, extractConcepts('여름 바다 느낌으로 시원하게', [])).level).toBe('full');
  });

  it('추천 이유가 코디에 없는 아이템을 언급하면 탈락', () => {
    const raw = {
      title: '러블리',
      items: outfit({ onepiece: 'D05', shoes: 'S01' }),
      scores: { color: 8, style: 8, request_fit: 8, silhouette: 8 },
      reason: '초록 나뭇잎 의상에 데님 멜빵바지를 매치했어요.',
    };
    const r = validateCandidates([raw], FULL, { exclude: [], requirePoint: false });
    expect(r.valid).toHaveLength(0);
    expect(r.errors[0]).toContain('데님 멜빵바지');
    const ok = validateCandidates([{ ...raw, reason: '초록 나뭇잎 의상에 브라운 레이스업 부츠를 매치했어요.' }], FULL, { exclude: [], requirePoint: false });
    expect(ok.valid).toHaveLength(1);
  });

  it('스트릿 요청: 메인이 겹치더라도 요청에 맞는 후보가 동떨어진 후보보다 먼저 뽑힌다', () => {
    const concepts = extractConcepts('힙한 스트릿 스포티룩', []);
    const mk = (items: any, sc: number) => ({
      title: '', items, reason: '', mainKey: items.onepiece ?? `${items.top}+${items.bottom}`,
      scores: { color: sc, style: sc, request_fit: sc, silhouette: sc },
    });
    const picked = rankAndSelect(
      [mk(outfit({ top: 'T07', bottom: 'B07' }), 9), mk(outfit({ top: 'T06', bottom: 'B08' }), 9), mk(outfit({ onepiece: 'D06' }), 9), mk(outfit({ top: 'T07', bottom: 'B08' }), 8)],
      'style',
      3,
      (c) => mainFitTier(c, FULL, concepts),
    );
    expect(picked.map((p) => p.mainKey)).toEqual(['T07+B07', 'T06+B08', 'T07+B08']);
    expect(byId.get('D06')).toBeTruthy();
  });

  it('완화 단계에서도 같은 메인 아이템은 세 후보 중 최대 2번 (바다 요청: 네이비 티셔츠만 3번 나오던 문제)', () => {
    const concepts = extractConcepts('여름 바다 느낌으로 시원하게', []);
    const mk = (items: any, sc: number) => ({
      title: '', items, reason: '', mainKey: items.onepiece ?? `${items.top}+${items.bottom}`,
      scores: { color: sc, style: sc, request_fit: sc, silhouette: sc },
    });
    const picked = rankAndSelect(
      [mk(outfit({ top: 'T06', bottom: 'B06' }), 9), mk(outfit({ top: 'T06', bottom: 'B01' }), 8), mk(outfit({ top: 'T06', bottom: 'B02' }), 8), mk(outfit({ onepiece: 'D05' }), 7)],
      'balanced',
      3,
      (c) => mainFitTier(c, FULL, concepts),
    );
    expect(picked.map((p) => p.mainKey)).toEqual(['T06+B06', 'T06+B01', 'D05']);
  });

  it('스키마는 아이템을 먼저, 코디명은 나중에 생성하게 한다', () => {
    const schema = buildResponseSchema(FULL) as any;
    expect(Object.keys(schema.properties.candidates.items.properties)).toEqual(['items', 'scores', 'reason', 'title']);
  });
});
