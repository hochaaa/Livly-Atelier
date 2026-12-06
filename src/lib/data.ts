import { CATALOG } from '../../shared/catalog';
import { itemKeyOf, normalizeOutfit } from '../../shared/outfit';
import type { Item, OutfitItems, RecommendRequestBody, RecommendResponse, Scores } from '../../shared/types';
import { supabase } from './supabase';

const SORT = new Map(CATALOG.map((c, i) => [c.id, i]));

export async function getWardrobe(): Promise<Item[]> {
  const { data, error } = await supabase.from('user_items').select('item:items(*)');
  if (error) throw error;
  return (data ?? [])
    .map((r: { item: unknown }) => r.item as Item)
    .filter(Boolean)
    .sort((a, b) => (SORT.get(a.id) ?? 999) - (SORT.get(b.id) ?? 999));
}

/** 전체 아이템 메타데이터 (보유 여부와 상관없이 저장한 코디를 표시하기 위해) */
export async function getAllItems(): Promise<Item[]> {
  const { data, error } = await supabase.from('items').select('*');
  if (error) throw error;
  return (data ?? []) as Item[];
}

export async function getCurrentOutfit(): Promise<OutfitItems | null> {
  const { data, error } = await supabase.from('current_outfits').select('items').maybeSingle();
  if (error) throw error;
  return data ? normalizeOutfit(data.items) : null;
}

export async function applyOutfit(userId: string, items: OutfitItems): Promise<void> {
  const { error } = await supabase
    .from('current_outfits')
    .upsert({ user_id: userId, items, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

export interface SavedOutfit {
  id: string;
  title: string;
  items: OutfitItems;
  item_key: string;
  reason: string | null;
  scores: Scores | null;
  created_at: string;
}

export async function listSaved(): Promise<SavedOutfit[]> {
  const { data, error } = await supabase.from('saved_outfits').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...r, items: normalizeOutfit(r.items) })) as SavedOutfit[];
}

export type SaveResult = 'saved' | 'duplicate';

export async function saveOutfit(o: { title: string; items: OutfitItems; reason: string | null; scores: Scores | null }): Promise<SaveResult> {
  const { error } = await supabase.from('saved_outfits').insert({
    title: o.title,
    items: o.items,
    item_key: itemKeyOf(o.items),
    reason: o.reason,
    scores: o.scores,
  });
  if (error) {
    if (error.code === '23505') return 'duplicate';
    throw error;
  }
  return 'saved';
}

export async function deleteSaved(id: string): Promise<void> {
  const { error } = await supabase.from('saved_outfits').delete().eq('id', id);
  if (error) throw error;
}

/** 구성 아이템이 같은 저장 코디를 삭제 (저장 버튼으로 저장 취소) */
export async function deleteSavedByKey(itemKey: string): Promise<void> {
  const { error } = await supabase.from('saved_outfits').delete().eq('item_key', itemKey);
  if (error) throw error;
}

export async function renameSaved(id: string, title: string): Promise<void> {
  const { error } = await supabase.from('saved_outfits').update({ title }).eq('id', id);
  if (error) throw error;
}

// ------------------------------------------------------------------ AI 추천 API

export const CLIENT_TIMEOUT_MS = 20_000; // 화면 기준 최대 20초 (문서 6-5)

export function warmUpRecommend(): void {
  fetch('/api/recommend', { method: 'GET' }).catch(() => {});
}

export async function requestRecommendation(body: RecommendRequestBody): Promise<RecommendResponse> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  try {
    const res = await fetch('/api/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => null)) as RecommendResponse | null;
    if (json && 'status' in json) return json;
    return { status: 'error', code: 'server', message: `서버 응답을 읽지 못했어요 (${res.status}).` };
  } catch {
    if (controller.signal.aborted) return { status: 'error', code: 'timeout', message: '추천이 지연되고 있어요. 다시 시도해 주세요.' };
    return { status: 'error', code: 'server', message: '네트워크 연결을 확인해 주세요.' };
  } finally {
    clearTimeout(timer);
  }
}
