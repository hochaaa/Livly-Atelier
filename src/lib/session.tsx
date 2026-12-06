import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Item, OutfitItems } from '../../shared/types';
import { getAllItems, getCurrentOutfit, getWardrobe } from './data';
import { supabase } from './supabase';

interface SessionState {
  session: Session | null;
  ready: boolean;
  wardrobe: Item[];
  /** 표시용: 보유 여부와 상관없이 모든 아이템 */
  itemsById: Map<string, Item>;
  /** 지금 옷장에 있는 아이템 ID */
  ownedIds: Set<string>;
  current: OutfitItems | null;
  loadingData: boolean;
  dataError: string | null;
  refresh: () => Promise<void>;
  setCurrent: (o: OutfitItems) => void;
}

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [wardrobe, setWardrobe] = useState<Item[]>([]);
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [current, setCurrent] = useState<OutfitItems | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const [w, c, all] = await Promise.all([getWardrobe(), getCurrentOutfit(), getAllItems().catch(() => [] as Item[])]);
      setWardrobe(w);
      setCurrent(c);
      setAllItems(all);
    } catch (e) {
      console.error('[session] 옷장 정보를 불러오지 못함:', e); // 원인은 개발자 도구에서 확인
      setDataError((e as Error).message);
    } finally {
      setLoadingData(false);
    }
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (userId) refresh();
    else {
      setWardrobe([]);
      setCurrent(null);
    }
  }, [userId, refresh]);

  const itemsById = useMemo(() => new Map([...allItems, ...wardrobe].map((it) => [it.id, it])), [allItems, wardrobe]);
  const ownedIds = useMemo(() => new Set(wardrobe.map((it) => it.id)), [wardrobe]);

  return (
    <Ctx.Provider value={{ session, ready, wardrobe, itemsById, ownedIds, current, loadingData, dataError, refresh, setCurrent }}>
      {children}
    </Ctx.Provider>
  );
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('SessionProvider 밖에서 useSession을 호출했습니다.');
  return v;
}
