// 문서 4-13 키워드 칩 매핑 규칙 + 자연어 키워드 사전.
// 요청 문장과 칩에서 "개념(concept)"을 뽑고, 각 개념이 아이템과 맞는지 판단한다.

export type ConceptKind = 'color' | 'style' | 'season' | 'point';

export interface Concept {
  id: string;
  label: string;
  kind: ConceptKind;
  /** 자연어에서 이 개념을 찾을 때 쓰는 단어(부분 일치) */
  triggers: string[];
  /** 매칭되는 분위기 태그 */
  tags?: string[];
  /** 매칭되는 색상 이름 (아이템 colors와 비교) */
  colors?: string[];
  /** AI에게 함께 전달하는 해석 기준 (태그·색상만으로 부족한 감각) */
  hint?: string;
}

const ALL = {
  achromatic: ['블랙', '화이트', '그레이', '다크 그레이', '차콜', '실버'],
  neutral_brown: ['아이보리', '베이지', '브라운', '다크 브라운', '더스티 브라운'],
  red: ['레드', '버건디'],
  yellow_orange: ['옐로우', '머스터드', '골드', '오렌지'],
  green: ['그린', '라임', '세이지 그린', '올리브'],
  blue: ['네이비', '워시드 블루'],
};

// 품질 점검 결과 반영: 오렌지·골드·올리브·세이지 그린만 있는 아이템은 봄·여름 느낌이 강해서
// 가을 아이템으로 판단할 때는 브라운·베이지·버건디·머스터드 중심 색만 쓰고, 나머지는 포인트 색으로만 안내한다.
export const AUTUMN_PALETTE = ['브라운', '다크 브라운', '더스티 브라운', '베이지', '버건디', '머스터드'];
export const AUTUMN_ACCENT = ['오렌지', '골드', '올리브', '세이지 그린'];

export const CONCEPTS: Concept[] = [
  // --- 키워드 칩 (문서 4-13) ---
  { id: 'cute', label: '귀여운', kind: 'style', triggers: ['귀여운', '귀엽', '귀여', '큐트'], tags: ['귀여운', '러블리', '장난스러운'] },
  { id: 'vintage', label: '빈티지', kind: 'style', triggers: ['빈티지', '레트로', '앤티크'], tags: ['빈티지', '레트로', '클래식'] },
  { id: 'casual', label: '캐주얼', kind: 'style', triggers: ['캐주얼', '편한', '편안', '데일리', '일상'], tags: ['캐주얼', '데일리', '스포티'] },
  { id: 'point', label: '포인트 아이템', kind: 'point', triggers: ['포인트'], tags: ['포인트', '유니크'] },
  { id: 'autumn', label: '가을 느낌', kind: 'season', triggers: ['가을'], tags: ['따뜻한', '클래식'], colors: AUTUMN_PALETTE,
    hint: `브라운·베이지·버건디·머스터드 중심의 따뜻하고 차분한 색감이에요. ${AUTUMN_ACCENT.join('·')}은 이 색들과 함께 쓸 때 작은 포인트로만 쓰고, 이 색들이 주가 되는 밝은 코디나 코스튬 느낌의 아이템은 봄·여름 느낌이 강해서 피하세요.` },

  // --- 색상 (문서 4-12 계열. 핑크와 보라는 요청 의도가 달라 나눠서 판단) ---
  { id: 'c_pink', label: '핑크', kind: 'color', triggers: ['핑크', '분홍'], colors: ['더스티 핑크'] },
  { id: 'c_purple', label: '퍼플', kind: 'color', triggers: ['보라', '퍼플', '라벤더', '모브'], colors: ['모브', '모브 그레이'] },
  { id: 'c_red', label: '레드', kind: 'color', triggers: ['빨강', '빨간', '레드', '버건디', '와인색'], colors: ALL.red },
  { id: 'c_yellow', label: '옐로우·오렌지', kind: 'color', triggers: ['노랑', '노란', '옐로우', '오렌지', '주황', '머스터드', '골드', '금색'], colors: ALL.yellow_orange },
  { id: 'c_green', label: '그린', kind: 'color', triggers: ['초록', '녹색', '그린', '연두', '라임', '올리브', '카키'], colors: ALL.green },
  { id: 'c_blue', label: '블루', kind: 'color', triggers: ['파랑', '파란', '블루', '네이비', '남색', '데님', '하늘색'], colors: ALL.blue },
  { id: 'c_brown', label: '브라운·베이지', kind: 'color', triggers: ['브라운', '갈색', '베이지', '아이보리', '크림색'], colors: ALL.neutral_brown },
  { id: 'c_mono', label: '무채색', kind: 'color', triggers: ['블랙', '검정', '검은', '화이트', '하얀', '흰색', '그레이', '회색', '무채색', '모노톤'], colors: ALL.achromatic },

  // --- 태그 체계(문서 4-10)의 나머지 스타일·분위기 ---
  { id: 'lovely', label: '러블리', kind: 'style', triggers: ['러블리', '사랑스'], tags: ['러블리'] },
  { id: 'classic', label: '클래식', kind: 'style', triggers: ['클래식', '고전'], tags: ['클래식'] },
  { id: 'minimal', label: '미니멀', kind: 'style', triggers: ['미니멀', '심플', '깔끔'], tags: ['미니멀', '모던'] },
  { id: 'preppy', label: '프레피', kind: 'style', triggers: ['프레피', '교복', '학생'], tags: ['프레피'] },
  { id: 'sporty', label: '스포티', kind: 'style', triggers: ['스포티', '운동'], tags: ['스포티'] },
  { id: 'street', label: '스트릿', kind: 'style', triggers: ['스트릿', '힙한', '힙하'], tags: ['스트릿'] },
  { id: 'gothic', label: '고딕', kind: 'style', triggers: ['고딕'], tags: ['고딕'] },
  { id: 'dark', label: '다크', kind: 'style', triggers: ['다크', '어두운', '어둡'], tags: ['다크'] },
  { id: 'punk', label: '펑크', kind: 'style', triggers: ['펑크'], tags: ['펑크'] },
  { id: 'elegant', label: '우아한', kind: 'style', triggers: ['우아', '엘레강스'], tags: ['우아한'] },
  { id: 'neat', label: '단정한', kind: 'style', triggers: ['단정'], tags: ['단정한'] },
  { id: 'natural', label: '내추럴', kind: 'style', triggers: ['내추럴', '자연'], tags: ['내추럴'] },
  { id: 'fresh', label: '청량한', kind: 'style', triggers: ['청량', '시원'], tags: ['청량한'], colors: [...ALL.blue, '화이트'], hint: '블루·화이트 계열의 시원하고 가벼운 느낌이에요.' },
  { id: 'lively', label: '경쾌한', kind: 'style', triggers: ['경쾌', '발랄'], tags: ['경쾌한'] },
  { id: 'warm', label: '따뜻한', kind: 'style', triggers: ['따뜻', '포근'], tags: ['따뜻한'] },
  { id: 'smart', label: '지적인', kind: 'style', triggers: ['지적'], tags: ['지적인'] },
  { id: 'unique', label: '유니크', kind: 'style', triggers: ['유니크', '독특', '개성'], tags: ['유니크'] },
  { id: 'playful', label: '장난스러운', kind: 'style', triggers: ['장난'], tags: ['장난스러운'] },
  { id: 'fancy', label: '화려한', kind: 'style', triggers: ['화려'], tags: ['화려한'] },
  { id: 'fantasy', label: '판타지', kind: 'style', triggers: ['판타지', '신비', '마법'], tags: ['판타지'] },
  { id: 'fairytale', label: '동화풍', kind: 'style', triggers: ['동화'], tags: ['동화풍'] },
  { id: 'costume', label: '코스튬', kind: 'style', triggers: ['코스튬', '코스프레', '분장'], tags: ['코스튬'] },
];

/** 화면의 키워드 칩 (문서 3장) */
export const CHIP_IDS = ['cute', 'vintage', 'casual', 'point', 'autumn'] as const;

const byId = new Map(CONCEPTS.map((c) => [c.id, c]));

export function conceptById(id: string): Concept | undefined {
  return byId.get(id);
}

/** 요청 문장 + 선택한 칩에서 개념 목록을 뽑는다. 사전에 없는 요청이면 빈 배열. */
export function extractConcepts(text: string, chipIds: string[]): Concept[] {
  const found = new Map<string, Concept>();
  for (const id of chipIds) {
    const c = byId.get(id);
    if (c) found.set(c.id, c);
  }
  const normalized = text.replace(/\s+/g, ' ');
  for (const c of CONCEPTS) {
    if (found.has(c.id)) continue;
    if (c.triggers.some((t) => normalized.includes(t))) found.set(c.id, c);
  }
  // "귀여운"을 찾았다면 그 안의 "러블리" 같은 하위 개념이 중복되지 않게 그대로 둔다(태그 매칭은 합집합이라 무해).
  return [...found.values()];
}

export interface MatchableItem {
  colors: string[];
  tags: string[];
}

export function itemMatchesConcept(item: MatchableItem, c: Concept): boolean {
  const tagHit = !!c.tags && c.tags.some((t) => item.tags.includes(t));
  const colorHit = !!c.colors && c.colors.some((col) => item.colors.includes(col));
  return tagHit || colorHit;
}
