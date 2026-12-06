import { useCallback, useEffect, useState } from 'react';
import { itemKeyOf } from '../../shared/outfit';
import type { OutfitItems, Scores } from '../../shared/types';
import { deleteSavedByKey, listSaved, saveOutfit } from './data';
import { useDialog } from './dialog';
import { useToast } from './toast';

export const SAVE_NAME_MAX = 30;

/**
 * 저장 버튼 공통 동작
 * - 저장 전: 코디 이름 입력 팝업 → 저장
 * - 저장됨: "저장 목록에서 삭제할까요?" 예/아니오 → 예면 저장 취소
 */
export function useSavedToggle() {
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const dialog = useDialog();
  const toast = useToast();

  useEffect(() => {
    listSaved()
      .then((list) => setSavedKeys(new Set(list.map((s) => s.item_key))))
      .catch(() => {});
  }, []);

  const isSaved = useCallback((items: OutfitItems) => savedKeys.has(itemKeyOf(items)), [savedKeys]);

  const toggle = useCallback(
    async (o: { items: OutfitItems; defaultTitle?: string; reason?: string | null; scores?: Scores | null }) => {
      const key = itemKeyOf(o.items);
      if (busyKey) return;

      if (savedKeys.has(key)) {
        const ok = await dialog.confirm({ title: '저장 목록에서 삭제할까요?', confirmLabel: '예', cancelLabel: '아니오' });
        if (!ok) return;
        setBusyKey(key);
        try {
          await deleteSavedByKey(key);
          setSavedKeys((s) => {
            const n = new Set(s);
            n.delete(key);
            return n;
          });
          toast('저장 목록에서 삭제했어요');
        } catch (e) {
          toast(`삭제하지 못했어요: ${(e as Error).message}`);
        } finally {
          setBusyKey(null);
        }
        return;
      }

      const title = await dialog.prompt({
        title: '코디 이름을 정해 주세요',
        message: '저장한 코디 목록에 이 이름으로 보여요.',
        defaultValue: o.defaultTitle ?? '',
        placeholder: '예) 주말 피크닉 룩',
        maxLength: SAVE_NAME_MAX,
      });
      if (!title) return;
      setBusyKey(key);
      try {
        const r = await saveOutfit({ title, items: o.items, reason: o.reason ?? null, scores: o.scores ?? null });
        setSavedKeys((s) => new Set(s).add(key));
        toast(r === 'duplicate' ? '이미 저장한 코디예요' : `'${title}'(으)로 저장했어요`);
      } catch (e) {
        toast(`저장하지 못했어요: ${(e as Error).message}`);
      } finally {
        setBusyKey(null);
      }
    },
    [busyKey, savedKeys, dialog, toast],
  );

  return { isSaved, toggle, busyKey };
}
