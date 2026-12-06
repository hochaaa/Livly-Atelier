import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { outfitIds } from '../../shared/outfit';
import { OutfitItemList } from '../components/OutfitBoard';
import { OutfitPreview } from '../components/OutfitPreview';
import { Icon, Spinner, TopBar } from '../components/ui';
import { applyOutfit, deleteSaved, listSaved, renameSaved, type SavedOutfit } from '../lib/data';
import { useDialog } from '../lib/dialog';
import { useSession } from '../lib/session';
import { useToast } from '../lib/toast';
import { SAVE_NAME_MAX } from '../lib/useSavedToggle';

export function SavedPage() {
  const { itemsById, ownedIds, session, setCurrent } = useSession();
  const toast = useToast();
  const dialog = useDialog();
  const nav = useNavigate();
  const [list, setList] = useState<SavedOutfit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = list?.find((o) => o.id === openId) ?? null;

  useEffect(() => {
    listSaved()
      .then(setList)
      .catch((e) => setError((e as Error).message));
  }, []);

  const ownsAll = (o: SavedOutfit) => outfitIds(o.items).every((id) => ownedIds.has(id));

  async function wear(o: SavedOutfit) {
    if (!session) return;
    try {
      await applyOutfit(session.user.id, o.items);
      setCurrent(o.items);
      toast(`'${o.title}'(으)로 갈아입었어요`);
      nav('/');
    } catch (e) {
      toast(`적용하지 못했어요: ${(e as Error).message}`);
    }
  }

  /** 저장 버튼(저장됨) → 예/아니오 확인 → 예면 저장 취소 */
  async function unsave(o: SavedOutfit) {
    const ok = await dialog.confirm({ title: '저장 목록에서 삭제할까요?', message: `'${o.title}'`, confirmLabel: '예', cancelLabel: '아니오' });
    if (!ok) return;
    try {
      await deleteSaved(o.id);
      setList((l) => l?.filter((x) => x.id !== o.id) ?? null);
      if (openId === o.id) setOpenId(null);
      toast('저장 목록에서 삭제했어요');
    } catch (e) {
      toast(`삭제하지 못했어요: ${(e as Error).message}`);
    }
  }

  async function rename(o: SavedOutfit) {
    const title = await dialog.prompt({
      title: '코디 이름 바꾸기',
      defaultValue: o.title,
      placeholder: '예) 주말 피크닉 룩',
      confirmLabel: '변경',
      maxLength: SAVE_NAME_MAX,
    });
    if (!title || title === o.title) return;
    try {
      await renameSaved(o.id, title);
      setList((l) => l?.map((x) => (x.id === o.id ? { ...x, title } : x)) ?? null);
      toast('코디 이름을 바꿨어요');
    } catch (e) {
      toast(`이름을 바꾸지 못했어요: ${(e as Error).message}`);
    }
  }

  return (
    <main className="page">
      <TopBar title="저장한 코디" back="/" />
      {error && <div className="notice notice--warn">{error}</div>}
      {!list && !error && (
        <div className="center-fill">
          <Spinner />
        </div>
      )}
      {list && list.length === 0 && (
        <div className="empty">
          <Icon name="bookmark" size={36} />
          <p>아직 저장한 코디가 없어요.</p>
          <Link to="/recommend" className="btn btn--primary">
            <Icon name="sparkle" /> AI 코디 추천 받기
          </Link>
        </div>
      )}
      {list && list.length > 0 && (
        <div className="saved-grid">
          {list.map((o) => (
            <article key={o.id} className="saved-card">
              <button className="saved-card__body" onClick={() => setOpenId(o.id)} aria-label={`${o.title} 자세히 보기`}>
                <OutfitPreview items={o.items} itemsById={itemsById} ownedIds={ownedIds} variant="card" />
              </button>
              <div className="saved-card__title">
                <h3>{o.title}</h3>
                <button className="icon-btn icon-btn--sm" aria-label={`${o.title} 이름 바꾸기`} onClick={() => rename(o)}>
                  <Icon name="pencil" size={15} />
                </button>
              </div>
              <time>{formatDate(o.created_at)}</time>
              <div className="saved-card__actions">
                <button className="btn btn--primary btn--sm" disabled={!ownsAll(o)} onClick={() => wear(o)}>
                  {ownsAll(o) ? '바로 착용' : '옷장에 없음'}
                </button>
                <button className="save-btn save-btn--on save-btn--icon" aria-label="저장됨 (누르면 저장 취소)" onClick={() => unsave(o)}>
                  <Icon name="bookmark-fill" size={17} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {open && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={open.title} onClick={() => setOpenId(null)}>
          <div className="sheet__panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet__head">
              <div className="sheet__title">
                <h2>{open.title}</h2>
                <button className="icon-btn icon-btn--sm" aria-label="이름 바꾸기" onClick={() => rename(open)}>
                  <Icon name="pencil" size={16} />
                </button>
              </div>
              <button className="icon-btn" aria-label="닫기" onClick={() => setOpenId(null)}>
                <Icon name="close" />
              </button>
            </div>
            <OutfitPreview items={open.items} itemsById={itemsById} ownedIds={ownedIds} />
            <OutfitItemList items={open.items} itemsById={itemsById} ownedIds={ownedIds} />
            {!ownsAll(open) && <p className="hint">지금 옷장에 없는 아이템이 있어서 바로 착용할 수 없어요.</p>}
            {open.reason && (
              <div className="rec-card__reason">
                <strong>AI 추천 이유</strong>
                <p>{open.reason}</p>
              </div>
            )}
            <div className="sheet__actions">
              <button className="btn btn--primary" disabled={!ownsAll(open)} onClick={() => wear(open)}>
                바로 착용
              </button>
              <button className="save-btn save-btn--on" onClick={() => unsave(open)} aria-label="저장됨 (누르면 저장 취소)">
                <Icon name="bookmark-fill" size={18} /> 저장됨
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}
