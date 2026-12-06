import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SLOTS, SLOT_LABEL, isRecommendable, type Slot } from '../../shared/catalog';
import { emptyOutfit, outfitIds, toggleWear } from '../../shared/outfit';
import type { Item, OutfitItems } from '../../shared/types';
import { ItemThumb } from '../components/ItemThumb';
import { OutfitItemList } from '../components/OutfitBoard';
import { FloatingMini } from '../components/FloatingMini';
import { MiniAvatar, OutfitPreview } from '../components/OutfitPreview';
import { Brand, Icon, Spinner } from '../components/ui';
import { applyOutfit } from '../lib/data';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { useToast } from '../lib/toast';
import { useSavedToggle } from '../lib/useSavedToggle';
import { displayAccount } from '../lib/username';

const SAVE_DELAY_MS = 600; // 연속으로 갈아입을 때는 마지막 상태만 저장
const UNDO_LIMIT = 20;

type Tab = Slot | 'all' | 'worn';

export function HomePage() {
  const { wardrobe, itemsById, current, setCurrent, loadingData, dataError, session, refresh } = useSession();
  const [tab, setTab] = useState<Tab>('all');
  const [menuOpen, setMenuOpen] = useState(false);
  const saved = useSavedToggle();
  const toast = useToast();

  const outfit = current ?? emptyOutfit();
  const wornIds = useMemo(() => new Set(outfitIds(outfit)), [outfit]);
  const isEmpty = wornIds.size === 0;
  const currentSaved = !isEmpty && saved.isSaved(outfit);

  // ------------------------------------------------------------------ 직접 갈아입기
  const [undoStack, setUndoStack] = useState<OutfitItems[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const persist = useCallback(
    (next: OutfitItems) => {
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        if (!session) return;
        try {
          await applyOutfit(session.user.id, next);
        } catch (e) {
          toast(`저장하지 못했어요: ${(e as Error).message}`);
          refresh(); // 서버 상태로 되돌림
        }
      }, SAVE_DELAY_MS);
    },
    [session, toast, refresh],
  );
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const changeOutfit = (next: OutfitItems) => {
    setUndoStack((s) => [...s.slice(-(UNDO_LIMIT - 1)), outfit]);
    setCurrent(next);
    persist(next);
  };

  const dress = (it: Item) => {
    const wasWorn = wornIds.has(it.id);
    const next = toggleWear(outfit, it);
    changeOutfit(next);
    if (wasWorn) {
      toast(`${it.name}을(를) 벗었어요`);
    } else if (it.category === 'onepiece' && (outfit.top || outfit.bottom)) {
      toast('원피스를 입어서 상의·하의를 벗었어요');
    } else if ((it.category === 'top' || it.category === 'bottom') && outfit.onepiece) {
      toast(`원피스 대신 ${SLOT_LABEL[it.category]}를 입었어요`);
    }
  };

  const undo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setUndoStack((s) => s.slice(0, -1));
    setCurrent(prev);
    persist(prev);
  };

  // ------------------------------------------------------------------ 옷장 탭
  const shown = useMemo(() => {
    if (tab === 'all') return wardrobe;
    if (tab === 'worn') return wardrobe.filter((it) => wornIds.has(it.id));
    return wardrobe.filter((it) => it.category === tab);
  }, [wardrobe, tab, wornIds]);
  const counts = useMemo(() => {
    const m = new Map<Slot, number>();
    wardrobe.forEach((it) => m.set(it.category, (m.get(it.category) ?? 0) + 1));
    return m;
  }, [wardrobe]);

  // ------------------------------------------------------------------ 아바타가 화면 밖이면 작은 미리보기
  const heroRef = useRef<HTMLElement>(null);
  const [heroVisible, setHeroVisible] = useState(true);
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHeroVisible(e.intersectionRatio > 0.25), { threshold: [0, 0.25, 0.5] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <main className="page page--home">
      <header className="topbar">
        <Brand />
        <div className="menu">
          <button className="icon-btn" aria-label="메뉴" onClick={() => setMenuOpen((v) => !v)}>
            <Icon name="menu" />
          </button>
          {menuOpen && (
            <div className="menu__pop" role="menu">
              <p className="menu__label">{displayAccount(session?.user.email)}</p>
              <hr />
              <button role="menuitem" onClick={() => supabase.auth.signOut()}>
                로그아웃
              </button>
            </div>
          )}
        </div>
      </header>

      {dataError && (
        <div className="notice notice--warn">
          <Icon name="info" />
          <div>
            옷장 정보를 불러오지 못했어요. 잠시 후 새로고침해 주세요.
          </div>
        </div>
      )}

      <section className="card hero" ref={heroRef}>
        <div className="hero__head">
          <h2 className="section-title">지금 입은 코디</h2>
          <button className="icon-btn icon-btn--sm" aria-label="되돌리기" title="되돌리기" onClick={undo} disabled={undoStack.length === 0}>
            <Icon name="undo" size={18} />
          </button>
        </div>
        {loadingData && !current ? (
          <Spinner />
        ) : (
          <>
            <OutfitPreview items={outfit} itemsById={itemsById} variant="card" idle />
            {isEmpty ? (
              <p className="muted hero__empty">입은 옷이 없어요. 아래 옷장에서 골라 입어 보세요.</p>
            ) : (
              <OutfitItemList items={outfit} itemsById={itemsById} />
            )}
            <div className="hero__foot">
              <span className="muted hero__hint">옷장의 아이템을 누르면 바로 갈아입어요</span>
              <button
                className={`save-btn ${currentSaved ? 'save-btn--on' : ''}`}
                onClick={() => saved.toggle({ items: outfit })}
                disabled={!!saved.busyKey || isEmpty}
                aria-label={currentSaved ? '저장됨' : '지금 입은 코디 저장'}
              >
                <Icon name={currentSaved ? 'bookmark-fill' : 'bookmark'} size={18} />
                {currentSaved ? '저장됨' : '저장'}
              </button>
            </div>
          </>
        )}
      </section>

      <div className="home-actions">
        <Link to="/recommend" className="btn btn--primary btn--lg">
          <Icon name="sparkle" /> AI 코디 추천
        </Link>
        <Link to="/saved" className="btn btn--ghost btn--lg">
          <Icon name="bookmark" /> 저장한 코디
        </Link>
      </div>

      <section className="wardrobe">
        <div className="wardrobe__head">
          <h2 className="section-title">내 옷장</h2>
          <span className="muted">보유 아이템 {wardrobe.length}개</span>
        </div>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>
            전체
          </button>
          <button role="tab" aria-selected={tab === 'worn'} onClick={() => setTab('worn')}>
            착용 중 {wornIds.size}
          </button>
          {SLOTS.filter((s) => counts.get(s)).map((s) => (
            <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)}>
              {SLOT_LABEL[s].replace(' 액세서리', '')} {counts.get(s)}
            </button>
          ))}
        </div>
        {shown.length === 0 && tab === 'worn' && <p className="muted">지금 입고 있는 아이템이 없어요.</p>}
        <div className="grid">
          {shown.map((it) => {
            const worn = wornIds.has(it.id);
            return (
              <button
                key={it.id}
                className={`wardrobe-item ${worn ? 'wardrobe-item--worn' : ''}`}
                onClick={() => dress(it)}
                aria-pressed={worn}
                aria-label={`${it.name} ${worn ? '벗기' : '입기'}`}
              >
                <ItemThumb item={it} label badge={isRecommendable(it) ? undefined : 'AI 추천 제외'} />
                {worn && (
                  <span className="wardrobe-item__check" aria-hidden>
                    <Icon name="check" size={12} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {!heroVisible && !loadingData && (
        <FloatingMini label="지금 입은 코디 보기" onTap={() => heroRef.current?.scrollIntoView({ behavior: 'smooth' })}>
          <MiniAvatar items={outfit} itemsById={itemsById} />
        </FloatingMini>
      )}
    </main>
  );
}
