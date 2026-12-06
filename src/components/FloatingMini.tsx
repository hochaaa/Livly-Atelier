import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

const STORAGE_KEY = 'livly:miniAvatarPos';
const MARGIN = 8; // 화면 가장자리와의 최소 간격
const TAP_SLOP = 6; // 이만큼 움직이기 전까지는 탭으로 본다

type Pos = { x: number; y: number };

function loadPos(): Pos | null {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return v && typeof v.x === 'number' && typeof v.y === 'number' ? v : null;
  } catch {
    return null;
  }
}
function savePos(p: Pos) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* 저장 못 해도 이번 화면에서는 동작 */
  }
}

/**
 * 끌어서 원하는 곳에 둘 수 있는 떠 있는 미리보기.
 * 처음에는 CSS 기본 위치(우측 하단)에 있고, 한 번 옮기면 그 위치를 기억한다.
 * 살짝 누르기만 하면(TAP_SLOP 미만 이동) onTap을 부른다.
 */
export function FloatingMini({ children, onTap, label }: { children: ReactNode; onTap: () => void; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<Pos | null>(loadPos);
  const posRef = useRef(pos);
  posRef.current = pos;
  const drag = useRef<{ id: number; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamp = (p: Pos): Pos => {
    const w = ref.current?.offsetWidth ?? 120;
    const h = ref.current?.offsetHeight ?? 180;
    return {
      x: Math.min(Math.max(MARGIN, p.x), window.innerWidth - w - MARGIN),
      y: Math.min(Math.max(MARGIN, p.y), window.innerHeight - h - MARGIN),
    };
  };

  // 저장된 위치가 지금 화면 밖이면(창 크기 변경, 다른 기기) 안으로 들여놓는다
  useLayoutEffect(() => {
    if (posRef.current) setPos(clamp(posRef.current));
  }, []);
  useEffect(() => {
    const onResize = () => posRef.current && setPos(clamp(posRef.current));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return (
    <button
      ref={ref}
      className={`mini-avatar ${dragging ? 'is-dragging' : ''}`}
      style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
      aria-label={`${label} (끌어서 위치를 옮길 수 있어요)`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const r = ref.current!.getBoundingClientRect();
        drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
        ref.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.sx;
        const dy = e.clientY - d.sy;
        if (!d.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
        if (!d.moved) {
          d.moved = true;
          setDragging(true);
        }
        setPos(clamp({ x: d.ox + dx, y: d.oy + dy }));
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        setDragging(false);
        if (d.moved) {
          if (posRef.current) savePos(posRef.current);
        } else {
          onTap();
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
        setDragging(false);
      }}
      onClick={(e) => {
        // 키보드(Enter/Space)로 눌렀을 때만. 마우스·터치 탭은 onPointerUp에서 처리한다.
        if (e.detail === 0) onTap();
      }}
    >
      {children}
    </button>
  );
}
