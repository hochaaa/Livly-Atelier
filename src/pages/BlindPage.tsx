import { useEffect, useMemo, useState } from 'react';
import { BASE_AVATAR_PATH, buildAvatarLayers, storagePublicUrl } from '../../shared/avatar';
import { CATALOG, SLOTS, colorFamiliesOf } from '../../shared/catalog';
import { emptyOutfit } from '../../shared/outfit';
import type { Item, OutfitItems } from '../../shared/types';
import { OutfitItemList } from '../components/OutfitBoard';
import { AvatarCanvas } from '../components/OutfitPreview';
import { Brand } from '../components/ui';

// 블라인드 비교 평가 페이지 (/blind). 로그인 없이 열린다.
// public/blind-set.json의 코디를 평가자마다 순서를 섞어 하나씩 보여 주고, 좋음·보통·별로로 판정받는다.
// 어느 코디가 AI 추천인지는 이 페이지에 없다 (정답 파일은 eval-results/에만 있다).
// 결과는 서버에 보내지 않고, 마지막에 '결과 복사하기'로 평가자가 직접 전달한다.

interface BlindSet {
  setId: string;
  requests: { id: string; label: string }[];
  outfits: { id: string; request: string; items: Partial<OutfitItems> }[];
}
type Grade = 'g' | 's' | 'b';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) ?? '';
const BASE_URL = storagePublicUrl(SUPABASE_URL, BASE_AVATAR_PATH);
const ITEMS_BY_ID = new Map<string, Item>(
  CATALOG.map((c) => [
    c.id,
    { ...c, color_families: colorFamiliesOf(c.colors), image_url: null, layer_url: storagePublicUrl(SUPABASE_URL, `items/${c.id}.png`) } as Item,
  ]),
);

const GRADES: { id: Grade; label: string; action: string }[] = [
  { id: 'g', label: '좋음', action: '바로 이 코디로 입을래요' },
  { id: 's', label: '보통', action: '아이템 한두 개만 바꿀래요' },
  { id: 'b', label: '별로', action: '처음부터 다시 고를래요' },
];

function hashSeed(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}
function shuffled<T>(arr: T[], seed: number): T[] {
  let a = seed || 1;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const storeKey = (setId: string, rater: string) => `livly:blind:${setId}:${rater}`;
function loadGrades(setId: string, rater: string): Record<string, Grade> {
  try {
    return JSON.parse(localStorage.getItem(storeKey(setId, rater)) ?? '{}');
  } catch {
    return {};
  }
}
function saveGrades(setId: string, rater: string, grades: Record<string, Grade>) {
  try {
    localStorage.setItem(storeKey(setId, rater), JSON.stringify(grades));
  } catch {
    /* 저장이 안 되는 브라우저에서도 평가는 계속할 수 있다 */
  }
}

export function BlindPage() {
  const [set, setSet] = useState<BlindSet | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [rater, setRater] = useState('');
  const [started, setStarted] = useState(false);
  const [grades, setGrades] = useState<Record<string, Grade>>({});
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/blind-set.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setSet)
      .catch(() => setLoadError(true));
  }, []);

  // 평가자 이름으로 순서를 정한다: 요청 순서를 섞고, 같은 요청의 코디 6개도 섞는다
  const order = useMemo(() => {
    if (!set || !started) return [];
    const seed = hashSeed(rater.trim());
    return shuffled(set.requests, seed).flatMap((r, i) =>
      shuffled(
        set.outfits.filter((o) => o.request === r.id),
        seed + i + 1,
      ),
    );
  }, [set, started, rater]);

  if (loadError) return <Shell><p className="blind__lead">평가 세트를 불러오지 못했어요. 링크를 다시 확인해 주세요.</p></Shell>;
  if (!set) return <Shell><p className="blind__lead">불러오는 중…</p></Shell>;

  if (!started) {
    const name = rater.trim();
    return (
      <Shell>
        <h1 className="blind__title">코디 평가에 참여해 주셔서 고마워요</h1>
        <p className="blind__lead">
          요청 문장과 코디 {set.outfits.length}개를 하나씩 보여 드려요. 내가 이 요청을 한 사람이라면 이 코디를 받고 어떻게 할지 골라 주세요. 10~15분
          걸려요.
        </p>
        <ul className="blind__rules">
          {GRADES.map((g) => (
            <li key={g.id}>
              <b>{g.label}</b> {g.action}
            </li>
          ))}
        </ul>
        <p className="blind__note">같은 요청에 코디가 여러 개 나와요. 서로 비교하지 말고 하나씩 따로 판단해 주세요. 정답은 없어요.</p>
        <label className="field">
          <span>평가자 이름 (별명도 괜찮아요)</span>
          <input value={rater} maxLength={20} onChange={(e) => setRater(e.target.value)} />
        </label>
        <button
          className="btn btn--primary btn--block"
          disabled={!name}
          onClick={() => {
            const saved = loadGrades(set.setId, name);
            setGrades(saved);
            setStarted(true);
            // -1 = 이어서 하기: 아직 안 한 첫 코디부터 (순서가 정해진 뒤 계산)
            setIndex(-1);
          }}
        >
          시작하기
        </button>
      </Shell>
    );
  }

  const done = order.filter((o) => grades[o.id]).length;
  const firstOpen = order.findIndex((o) => !grades[o.id]);
  const at = index === -1 ? (firstOpen === -1 ? order.length : firstOpen) : index;
  const current = at < order.length ? order[at] : null;

  if (!current) {
    return <Finish set={set} rater={rater.trim()} grades={grades} order={order} copied={copied} setCopied={setCopied} onBack={() => setIndex(order.length - 1)} />;
  }

  const request = set.requests.find((r) => r.id === current.request)?.label ?? '';
  const choose = (g: Grade) => {
    const next = { ...grades, [current.id]: g };
    setGrades(next);
    saveGrades(set.setId, rater.trim(), next);
    // 다음은 아직 평가하지 않은 코디로 (뒤로 가서 고친 경우에도 자연스럽게 이어진다)
    const after = order.findIndex((o, i) => i > at && !next[o.id]);
    const before = order.findIndex((o) => !next[o.id]);
    setIndex(after >= 0 ? after : before >= 0 ? before : order.length);
  };

  return (
    <Shell>
      <div className="blind__progress">
        <span>
          {at + 1} / {order.length}
        </span>
        <div className="blind__bar">
          <i style={{ width: `${(done / order.length) * 100}%` }} />
        </div>
      </div>
      <div className="blind__request">
        <span>요청</span>{request}
      </div>
      <BlindOutfit items={current.items} />
      <div className="blind__grades">
        {GRADES.map((g) => (
          <button key={g.id} className={`blind__grade blind__grade--${g.id} ${grades[current.id] === g.id ? 'is-on' : ''}`} onClick={() => choose(g.id)}>
            <b>{g.label}</b>
            <span>{g.action}</span>
          </button>
        ))}
      </div>
      <div className="blind__nav">
        <button className="btn btn--ghost btn--sm" disabled={at === 0} onClick={() => setIndex(at - 1)}>
          이전
        </button>
        {done === order.length && (
          <button className="btn btn--ghost btn--sm" onClick={() => setIndex(order.length)}>
            결과 보기
          </button>
        )}
      </div>
    </Shell>
  );
}

function BlindOutfit({ items }: { items: Partial<OutfitItems> }) {
  const full = useMemo(() => ({ ...emptyOutfit(), ...items }) as OutfitItems, [items]);
  const avatar = useMemo(() => buildAvatarLayers(full, ITEMS_BY_ID, BASE_URL), [full]);
  return (
    <div className="blind__outfit">
      <div className="blind__avatar">{avatar.ok && <AvatarCanvas layers={avatar.layers} />}</div>
      <OutfitItemList items={Object.fromEntries(SLOTS.filter((s) => full[s]).map((s) => [s, full[s]])) as OutfitItems} itemsById={ITEMS_BY_ID} />
    </div>
  );
}

function Finish({
  set,
  rater,
  grades,
  order,
  copied,
  setCopied,
  onBack,
}: {
  set: BlindSet;
  rater: string;
  grades: Record<string, Grade>;
  order: BlindSet['outfits'];
  copied: boolean;
  setCopied: (v: boolean) => void;
  onBack: () => void;
}) {
  const text = `LIVLY-BLIND ${set.setId} ${rater}\n${order
    .map((o) => o.id)
    .sort()
    .map((id) => `${id}=${grades[id] ?? '-'}`)
    .join(' ')}`;
  const counts = GRADES.map((g) => `${g.label} ${Object.values(grades).filter((v) => v === g.id).length}`).join(' · ');
  return (
    <Shell>
      <h1 className="blind__title">평가를 모두 마쳤어요. 고마워요!</h1>
      <p className="blind__lead">{counts}</p>
      <p className="blind__lead">아래 결과를 복사해서 평가를 부탁한 사람에게 메시지로 보내 주세요.</p>
      <textarea className="blind__result" readOnly value={text} rows={6} onFocus={(e) => e.currentTarget.select()} />
      <button
        className="btn btn--primary btn--block"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? '복사했어요' : '결과 복사하기'}
      </button>
      <button className="btn btn--ghost btn--block" onClick={onBack}>
        다시 보고 고치기
      </button>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="page blind">
      <header className="blind__head">
        <Brand />
        <span className="blind__tag">코디 평가</span>
      </header>
      {children}
    </main>
  );
}
