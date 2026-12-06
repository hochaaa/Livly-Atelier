import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export function TopBar({ title, back, right }: { title: ReactNode; back?: boolean | string; right?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="topbar">
      <div className="topbar__side">
        {back && (
          <button className="icon-btn" aria-label="뒤로" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}>
            <Icon name="back" />
          </button>
        )}
      </div>
      <h1 className="topbar__title">{title}</h1>
      <div className="topbar__side topbar__side--right">{right}</div>
    </header>
  );
}

export function Brand() {
  return (
    <span className="brand">
      <span className="brand__mark" aria-hidden>
        <Icon name="hanger" />
      </span>
      Livly Atelier
      <span className="brand__badge">AI 코디네이터</span>
    </span>
  );
}

type IconName = 'undo' | 'pencil' | 'back' | 'hanger' | 'sparkle' | 'bookmark' | 'bookmark-fill' | 'check' | 'refresh' | 'close' | 'menu' | 'trash' | 'info';

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'undo':
      return <svg {...p}><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>;
    case 'pencil':
      return <svg {...p}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M14 6l4 4" /></svg>;
    case 'back':
      return <svg {...p}><path d="M15 18l-6-6 6-6" /></svg>;
    case 'hanger':
      return <svg {...p}><path d="M12 5.5a2 2 0 1 1 2 2c-1 .3-2 .9-2 2v1L3.6 16.3c-.9.6-.5 1.7.5 1.7h15.8c1 0 1.4-1.1.5-1.7L12 10.5" /></svg>;
    case 'sparkle':
      return <svg {...p}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></svg>;
    case 'bookmark':
      return <svg {...p}><path d="M6 4h12v17l-6-4-6 4z" /></svg>;
    case 'bookmark-fill':
      return <svg {...p} fill="currentColor"><path d="M6 4h12v17l-6-4-6 4z" /></svg>;
    case 'check':
      return <svg {...p} strokeWidth={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
    case 'refresh':
      return <svg {...p}><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></svg>;
    case 'close':
      return <svg {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>;
    case 'menu':
      return <svg {...p}><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></svg>;
    case 'trash':
      return <svg {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>;
    case 'info':
      return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>;
  }
}

export function Spinner() {
  return <span className="spinner" aria-label="불러오는 중" />;
}
