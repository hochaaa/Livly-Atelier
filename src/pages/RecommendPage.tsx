import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Feasibility, RecommendedOutfit } from '../../shared/types';
import { OutfitItemList } from '../components/OutfitBoard';
import { OutfitPreview } from '../components/OutfitPreview';
import { Icon, TopBar } from '../components/ui';
import { applyOutfit, CLIENT_TIMEOUT_MS, requestRecommendation, warmUpRecommend } from '../lib/data';
import { useSession } from '../lib/session';
import { useToast } from '../lib/toast';
import { useSavedToggle } from '../lib/useSavedToggle';

const CHIPS = [
  { id: 'cute', label: '귀여운' },
  { id: 'vintage', label: '빈티지' },
  { id: 'casual', label: '캐주얼' },
  { id: 'point', label: '포인트 아이템' },
  { id: 'autumn', label: '가을 느낌' },
];
const MAX_LEN = 100;
const LOADING_STEPS = ['옷장을 살펴보는 중…', '색상 조합을 맞춰보는 중…', '코디를 완성하는 중…'];

type Phase =
  | { kind: 'input' }
  | { kind: 'loading' }
  | { kind: 'result'; candidates: RecommendedOutfit[]; feasibility: Feasibility; note: string | null; exhausted: string | null }
  | { kind: 'error'; message: string };

export function RecommendPage() {
  const nav = useNavigate();
  const toast = useToast();
  const { itemsById, session, setCurrent, wardrobe } = useSession();

  const [text, setText] = useState('');
  const [chips, setChips] = useState<string[]>([]);
  // 자연어 입력창은 '직접 입력' 칩을 눌렀을 때만 펼친다 (기본 화면을 칩 위주로 깔끔하게)
  const [customOpen, setCustomOpen] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [selected, setSelected] = useState<number | null>(null);
  const saved = useSavedToggle();
  const [applying, setApplying] = useState(false);
  // 지금까지 보여준 메인 조합 (다시 추천 시 제외 목록으로 누적, 문서 5-2 ⑤)
  const shown = useRef<string[]>([]);
  const lastResult = useRef<Extract<Phase, { kind: 'result' }> | null>(null);

  useEffect(() => {
    warmUpRecommend(); // 콜드 스타트 줄이기 (문서 6-5)
  }, []);

  const canSubmit = text.trim().length > 0 || chips.length > 0;

  async function run(fresh: boolean) {
    if (fresh) shown.current = [];
    setPhase({ kind: 'loading' });
    setSelected(null);
    const res = await requestRecommendation({ request: text, chips, exclude: shown.current });

    if (res.status === 'ok') {
      shown.current = [...shown.current, ...res.candidates.map((c) => c.mainKey)];
      const next = { kind: 'result' as const, candidates: res.candidates, feasibility: res.feasibility, note: res.feasibility_note, exhausted: null };
      lastResult.current = next;
      setPhase(next);
    } else if (res.status === 'exhausted') {
      // 조합 소진 → 안내 후 제외 목록 초기화
      shown.current = [];
      const prev = lastResult.current;
      if (prev) setPhase({ ...prev, exhausted: res.message });
      else setPhase({ kind: 'error', message: res.message });
    } else {
      setPhase({ kind: 'error', message: res.message });
    }
  }

  async function onApply() {
    if (phase.kind !== 'result' || selected === null || !session) return;
    const c = phase.candidates[selected];
    setApplying(true);
    try {
      await applyOutfit(session.user.id, c.items);
      setCurrent(c.items);
      toast(`'${c.title}'(으)로 갈아입었어요`);
      nav('/');
    } catch (e) {
      toast(`적용하지 못했어요: ${(e as Error).message}`);
    } finally {
      setApplying(false);
    }
  }

  // ------------------------------------------------------------------ 화면
  if (phase.kind === 'loading') return <LoadingView />;

  if (phase.kind === 'error') {
    return (
      <main className="page">
        <TopBar title="AI 코디 추천" back="/" />
        <div className="empty">
          <Icon name="info" size={36} />
          <p>{phase.message}</p>
          <div className="row">
            <button className="btn btn--ghost" onClick={() => setPhase({ kind: 'input' })}>
              요청 바꾸기
            </button>
            <button className="btn btn--primary" onClick={() => run(false)}>
              <Icon name="refresh" /> 다시 시도
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (phase.kind === 'result') {
    return (
      <main className="page page--result">
        <TopBar
          title="AI 조합 추천 결과"
          back="/"
          right={
            <button className="icon-btn" aria-label="요청 바꾸기" onClick={() => setPhase({ kind: 'input' })}>
              <Icon name="close" />
            </button>
          }
        />
        <p className="request-echo">
          “{[text.trim(), ...chips.map((id) => CHIPS.find((c) => c.id === id)?.label)].filter(Boolean).join(' · ')}”
        </p>

        {phase.exhausted && (
          <div className="notice">
            <Icon name="info" />
            <div>
              {phase.exhausted}
              <br />
              <small>다시 추천을 누르면 처음부터 새로 추천해 드려요.</small>
            </div>
          </div>
        )}
        {phase.note && phase.feasibility !== 'full' && (
          <div className="notice notice--pink">
            <span className="notice__emoji" aria-hidden>
              💬
            </span>
            <div>{phase.note}</div>
          </div>
        )}

        <Carousel count={phase.candidates.length}>
          {phase.candidates.map((c, i) => {
            const isSel = selected === i;
            const isSaved = saved.isSaved(c.items);
            return (
              <article
                key={c.mainKey}
                className={`rec-card ${isSel ? 'rec-card--selected' : ''}`}
                onClick={() => setSelected(i)}
                aria-pressed={isSel}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(i)}
              >
                {isSel && (
                  <span className="rec-card__check" aria-label="선택됨">
                    <Icon name="check" size={16} />
                  </span>
                )}
                <header className="rec-card__head">
                  <span className="rec-card__rank">추천 {i + 1}</span>
                  <h2>{c.title}</h2>
                </header>
                <OutfitPreview items={c.items} itemsById={itemsById} variant="card" />
                <OutfitItemList items={c.items} itemsById={itemsById} />
                <div className="rec-card__reason">
                  <strong>추천 이유</strong>
                  <p>{c.reason}</p>
                </div>
                <footer className="rec-card__foot">
                  <button
                    className={`save-btn ${isSaved ? 'save-btn--on' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      saved.toggle({ items: c.items, defaultTitle: c.title, reason: c.reason, scores: c.scores });
                    }}
                    aria-label={isSaved ? '저장됨' : '코디 저장'}
                  >
                    <Icon name={isSaved ? 'bookmark-fill' : 'bookmark'} size={18} />
                    {isSaved ? '저장됨' : '저장'}
                  </button>
                </footer>
              </article>
            );
          })}
        </Carousel>

        <div className="bottom-bar">
          <button className="btn btn--ghost" onClick={() => run(false)}>
            <Icon name="refresh" /> 다시 추천
          </button>
          <button className="btn btn--primary" disabled={selected === null || applying} onClick={onApply}>
            {selected === null ? '코디를 선택해 주세요' : applying ? '적용 중…' : '이 코디로 적용'}
          </button>
        </div>
      </main>
    );
  }

  // input
  return (
    <main className="page">
      <TopBar title="AI 코디 추천" back="/" />
      <section className="card ask">
        <img src="/favicon.svg" alt="" className="ask__mascot" />
        <h2>어떤 코디를 원하나요?</h2>
        <p className="muted">보유 아이템 {wardrobe.length}개 안에서만 골라 드려요.</p>
        <div className="chips">
          {CHIPS.map((c) => {
            const on = chips.includes(c.id);
            return (
              <button
                key={c.id}
                className={`chip ${on ? 'chip--on' : ''}`}
                aria-pressed={on}
                onClick={() => setChips((xs) => (on ? xs.filter((x) => x !== c.id) : [...xs, c.id]))}
              >
                + {c.label}
              </button>
            );
          })}
          <button
            className={`chip chip--custom ${customOpen ? 'chip--on' : ''}`}
            aria-pressed={customOpen}
            aria-expanded={customOpen}
            onClick={() => {
              if (customOpen) {
                // 닫으면 입력한 문장도 요청에서 빠진다
                setCustomOpen(false);
                setText('');
              } else {
                setCustomOpen(true);
                requestAnimationFrame(() => textRef.current?.focus());
              }
            }}
          >
            + 직접 입력
          </button>
        </div>
        {customOpen && (
          <div className="textarea-wrap textarea-wrap--reveal">
            <textarea
              ref={textRef}
              value={text}
              maxLength={MAX_LEN}
              placeholder={'원하는 스타일을 자유롭게 적어 주세요.\n예) 귀엽고 빈티지한 느낌의 코디를 추천해 줘!'}
              onChange={(e) => setText(e.target.value)}
              rows={3}
            />
            <span className="counter">
              {text.length}/{MAX_LEN}
            </span>
          </div>
        )}
        <button className="btn btn--primary btn--block btn--lg" disabled={!canSubmit} onClick={() => run(true)}>
          코디 추천 받기
        </button>
      </section>
    </main>
  );
}

function LoadingView() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    // 단계 문구를 제한 시간 앞쪽 60% 동안 나눠서 넘긴다 (20초 기준 약 4초 간격)
    const t = setInterval(() => setStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1)), (CLIENT_TIMEOUT_MS * 0.6) / LOADING_STEPS.length);
    return () => clearInterval(t);
  }, []);
  return (
    <main className="page loading" aria-busy="true">
      <div className="loading__stage">
        <div className="loading__hanger">
          <Icon name="hanger" size={56} />
        </div>
        <div className="loading__sparkles" aria-hidden>
          <Icon name="sparkle" size={18} />
          <Icon name="sparkle" size={12} />
          <Icon name="sparkle" size={14} />
        </div>
      </div>
      <p className="loading__msg" key={step}>
        {LOADING_STEPS[step]}
      </p>
      <ol className="loading__steps">
        {LOADING_STEPS.map((s, i) => (
          <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}>
            {s.replace('…', '')}
          </li>
        ))}
      </ol>
      <div className="loading__bar">
        <span style={{ animationDuration: `${CLIENT_TIMEOUT_MS}ms` }} />
      </div>
    </main>
  );
}

function Carousel({ count, children }: { count: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    const w = el.scrollWidth / count;
    setActive(Math.round(el.scrollLeft / w));
  };
  const go = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const card = el.children[i] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  };
  return (
    <div className="carousel">
      <div className="carousel__track" ref={ref} onScroll={onScroll}>
        {children}
      </div>
      {count > 1 && (
        <div className="dots" role="tablist" aria-label="추천 후보">
          {Array.from({ length: count }, (_, i) => (
            <button key={i} role="tab" aria-selected={i === active} aria-label={`추천 ${i + 1}`} onClick={() => go(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
