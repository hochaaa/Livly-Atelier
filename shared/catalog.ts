// 문서 4장(실제 보유 아이템)과 4-12(색상 계열 정규화)를 코드로 옮긴 단일 원본.
// DB 시드 SQL(scripts/generate-sql.ts)도 이 파일에서 생성한다.

export const SLOTS = ['onepiece', 'top', 'bottom', 'shoes', 'head', 'right_hand', 'body'] as const;
export type Slot = (typeof SLOTS)[number];

export const MAIN_SLOTS: readonly Slot[] = ['onepiece', 'top', 'bottom'];

export const SLOT_LABEL: Record<Slot, string> = {
  onepiece: '원피스',
  top: '상의',
  bottom: '하의',
  shoes: '신발',
  head: '머리 액세서리',
  right_hand: '오른손 액세서리',
  body: '바디 액세서리',
};

export const COLOR_FAMILIES = [
  'achromatic',
  'neutral_brown',
  'red',
  'yellow_orange',
  'green',
  'blue',
  'pink_purple',
] as const;
export type ColorFamily = (typeof COLOR_FAMILIES)[number];

export const COLOR_FAMILY_LABEL: Record<ColorFamily, string> = {
  achromatic: '무채색',
  neutral_brown: '뉴트럴·브라운',
  red: '레드',
  yellow_orange: '옐로우·오렌지',
  green: '그린',
  blue: '블루',
  pink_purple: '핑크·퍼플',
};

/** 아이템 색상 이름 → 색상 계열 (문서 4-12) */
export const COLOR_TO_FAMILY: Record<string, ColorFamily> = {
  블랙: 'achromatic',
  화이트: 'achromatic',
  그레이: 'achromatic',
  '다크 그레이': 'achromatic',
  차콜: 'achromatic',
  실버: 'achromatic',
  아이보리: 'neutral_brown',
  베이지: 'neutral_brown',
  브라운: 'neutral_brown',
  '다크 브라운': 'neutral_brown',
  '더스티 브라운': 'neutral_brown',
  레드: 'red',
  버건디: 'red',
  옐로우: 'yellow_orange',
  머스터드: 'yellow_orange',
  골드: 'yellow_orange',
  오렌지: 'yellow_orange',
  그린: 'green',
  라임: 'green',
  '세이지 그린': 'green',
  올리브: 'green',
  네이비: 'blue',
  '워시드 블루': 'blue',
  '더스티 핑크': 'pink_purple',
  모브: 'pink_purple',
  '모브 그레이': 'pink_purple',
};

/** 이미지가 없을 때 색상 카드로 보여주기 위한 대표 색 */
export const COLOR_HEX: Record<string, string> = {
  블랙: '#2b2b2b',
  화이트: '#fbfbf8',
  그레이: '#9e9e9e',
  '다크 그레이': '#5a5a5a',
  차콜: '#3f3f46',
  실버: '#c0c4cc',
  아이보리: '#f6f0df',
  베이지: '#e3d3b5',
  브라운: '#8b5e3c',
  '다크 브라운': '#5b3a24',
  '더스티 브라운': '#9c7b68',
  레드: '#d23a3a',
  버건디: '#7b1e2e',
  옐로우: '#f2c94c',
  머스터드: '#d4a017',
  골드: '#c9a227',
  오렌지: '#f2994a',
  그린: '#4caf50',
  라임: '#a5d64a',
  '세이지 그린': '#9caf88',
  올리브: '#7a7b3a',
  네이비: '#26365f',
  '워시드 블루': '#7da0c4',
  '더스티 핑크': '#d8a7a7',
  모브: '#b48ead',
  '모브 그레이': '#9d8f9a',
};

export interface CatalogItem {
  id: string;
  name: string;
  category: Slot;
  colors: string[];
  tags: string[];
  layer_order: number;
  /** false면 옷장에는 보이지만 AI 추천에서는 제외 (예: 착용 시 아바타 자체가 바뀌는 변신 의상) */
  recommendable: boolean;
}

// 착용 레이어 순서 (assets/wearable_v1/manifest.json 기준, 기본 아바타는 10)
// 신발이 하의 아래, 하의(멜빵 등)가 상의 위에 그려진다.
const LAYER: Record<Slot, number> = {
  shoes: 20,
  top: 30,
  bottom: 40,
  onepiece: 40,
  body: 50,
  right_hand: 60,
  head: 70,
};

function item(
  id: string,
  name: string,
  category: Slot,
  colors: string[],
  tags: string[],
  layer?: number,
  recommendable = true,
): CatalogItem {
  return { id, name, category, colors, tags, layer_order: layer ?? LAYER[category], recommendable };
}

export const CATALOG: CatalogItem[] = [
  item('D01', '고딕 버클 롱코트 의상', 'onepiece', ['블랙', '버건디', '다크 그레이'], ['고딕', '클래식', '다크', '판타지']),
  item('D03', '오렌지 캐릭터 슈트', 'onepiece', ['오렌지', '아이보리'], ['귀여운', '유니크', '장난스러운', '코스튬']),
  item('D04', '빅 버튼 크림 원피스', 'onepiece', ['아이보리', '베이지', '브라운'], ['귀여운', '내추럴', '빈티지', '러블리']),
  item('D05', '초록 나뭇잎 의상', 'onepiece', ['라임', '그린'], ['내추럴', '유니크', '장난스러운', '코스튬']),
  item('D06', '레드 리본 블랙 원피스', 'onepiece', ['블랙', '화이트', '레드'], ['클래식', '프레피', '단정한', '러블리']),
  item('D07', '나비넥타이 멜빵 의상', 'onepiece', ['아이보리', '브라운', '옐로우'], ['빈티지', '클래식', '귀여운', '단정한']),

  item('T01', '투 버튼 배색 벌룬 상의', 'top', ['차콜', '아이보리'], ['미니멀', '모던', '유니크', '귀여운']),
  item('T02', '빅 칼라 퍼프 슬리브 블라우스', 'top', ['모브 그레이', '아이보리'], ['빈티지', '클래식', '러블리', '우아한']),
  item('T03', '아이보리 스트라이프 니트', 'top', ['아이보리', '차콜'], ['캐주얼', '미니멀', '내추럴', '데일리']),
  item('T04', '무지개 프린팅 반팔 티셔츠', 'top', ['아이보리', '옐로우', '그린', '오렌지'], ['캐주얼', '귀여운', '경쾌한', '데일리']),
  item('T05', '레드 패치 터틀넥 니트', 'top', ['레드', '머스터드'], ['빈티지', '캐주얼', '따뜻한', '포인트']),
  item('T06', '네이비 LRL 래글런 티셔츠', 'top', ['네이비', '화이트', '골드'], ['캐주얼', '스포티', '레트로', '데일리']),
  item('T07', '블랙 LRL 로고 스웨트셔츠', 'top', ['블랙', '골드'], ['캐주얼', '스포티', '스트릿', '데일리']),

  item('B01', '버튼 아이보리 플레어 스커트', 'bottom', ['아이보리', '브라운'], ['내추럴', '빈티지', '러블리', '귀여운']),
  item('B02', '레드 라인 미니스커트', 'bottom', ['레드', '아이보리'], ['프레피', '레트로', '귀여운', '경쾌한']),
  item('B03', '옐로우 체크 쇼츠', 'bottom', ['옐로우', '베이지'], ['빈티지', '캐주얼', '귀여운', '경쾌한']),
  item('B04', '그린 버튼 쇼츠', 'bottom', ['세이지 그린', '브라운'], ['내추럴', '빈티지', '캐주얼', '데일리']),
  item('B05', '그레이 버튼 멜빵 스커트', 'bottom', ['그레이', '차콜'], ['미니멀', '클래식', '프레피', '단정한']),
  item('B06', '데님 멜빵바지', 'bottom', ['워시드 블루'], ['캐주얼', '빈티지', '귀여운', '데일리']),
  item('B07', '옐로우 라인 트랙 쇼츠', 'bottom', ['블랙', '옐로우'], ['스포티', '캐주얼', '스트릿', '경쾌한']),
  item('B08', '옐로우 라인 트랙 팬츠', 'bottom', ['블랙', '옐로우'], ['스포티', '캐주얼', '스트릿', '데일리']),

  item('S01', '브라운 레이스업 부츠', 'shoes', ['브라운', '베이지'], ['빈티지', '클래식', '내추럴', '따뜻한']),
  item('S02', '프릴 양말 메리제인 슈즈', 'shoes', ['블랙', '아이보리'], ['클래식', '프레피', '러블리', '단정한']),
  item('S03', '블랙 레이스업 스니커즈', 'shoes', ['블랙', '화이트'], ['캐주얼', '스포티', '스트릿', '데일리']),

  item('H01', '골드 나선형 꽃 머리장식', 'head', ['골드', '옐로우', '화이트'], ['판타지', '유니크', '화려한', '포인트']),
  item('H02', '시스루 브라운 빅 리본', 'head', ['더스티 브라운', '모브'], ['빈티지', '클래식', '판타지', '러블리', '우아한']),
  item('H03', '앤티크 오너먼트 머리장식', 'head', ['네이비', '베이지', '더스티 핑크'], ['빈티지', '판타지', '우아한', '유니크']),
  item('H04', '무당벌레 머리장식', 'head', ['레드', '블랙'], ['귀여운', '내추럴', '장난스러운', '포인트']),
  item('H05', '그린 리본 밀짚모자', 'head', ['베이지', '옐로우', '그린'], ['내추럴', '빈티지', '캐주얼', '청량한']),
  item('H06', '초록 나뭇잎 머리장식', 'head', ['라임', '그린'], ['내추럴', '귀여운', '유니크', '장난스러운', '코스튬']),

  item('R01', '스트랩 앤티크 북', 'right_hand', ['브라운', '베이지', '올리브'], ['빈티지', '클래식', '판타지', '지적인']),
  item('R02', '브라운 비즈 스트랩 미니백', 'right_hand', ['아이보리', '브라운', '더스티 핑크'], ['클래식', '러블리', '귀여운', '단정한']),
  item('R03', '빅 실버 안전핀', 'right_hand', ['실버', '그레이'], ['스트릿', '펑크', '유니크', '장난스러운', '포인트']),

  item('A01', '사과 크로스백', 'body', ['레드', '브라운', '그린'], ['귀여운', '캐주얼', '장난스러운', '포인트']),
  // 꼬리 장식은 기본 아바타(10) 뒤에 그려야 하므로 5
  item('A02', '오렌지 캐릭터 꼬리 장식', 'body', ['오렌지'], ['귀여운', '유니크', '장난스러운', '코스튬'], 5),
];

/**
 * 서비스에서 뺀 아이템. DB(schema.sql)에서도 지우고, 지금 입은 코디·저장한 코디에서 정리한다.
 * - D02 빈티지 흔들목마: 착용하면 아바타 자체가 목마로 변해 코디 서비스 성격과 맞지 않음
 */
export const REMOVED_ITEM_IDS = ['D02'];

/** 문서 5-1 예시 보유 아이템 8개 (시연용 두 번째 계정) */
export const SAMPLE8_IDS = ['T03', 'T05', 'B04', 'B06', 'S01', 'S03', 'H04', 'A01'];

const CATALOG_BY_ID = new Map(CATALOG.map((c) => [c.id, c]));

/** AI 추천에 쓸 수 있는 아이템인지. DB의 recommendable 값이 있으면 그것을, 없으면 카탈로그 값을 따른다. */
export function isRecommendable(item: { id: string; recommendable?: boolean | null }): boolean {
  return item.recommendable ?? CATALOG_BY_ID.get(item.id)?.recommendable ?? true;
}

export function colorFamiliesOf(colors: string[]): ColorFamily[] {
  const set = new Set<ColorFamily>();
  for (const c of colors) {
    const f = COLOR_TO_FAMILY[c];
    if (f) set.add(f);
  }
  return [...set];
}
