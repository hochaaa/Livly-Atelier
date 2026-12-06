import { useState, type FormEvent } from 'react';
import { Brand } from '../components/ui';
import { supabase } from '../lib/supabase';
import { CATALOG } from '../../shared/catalog';
import { IdleAvatar } from '../components/IdleAvatar';

const LOGIN_OUTFIT = { onepiece: 'D07', shoes: 'S01' };

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            // 가입 확인 메일의 링크가 지금 접속한 주소(로컬 또는 배포 주소)로 돌아오게 한다
            options: { emailRedirectTo: window.location.origin },
          });
    setBusy(false);
    if (error) {
      setMessage(translate(error.message));
      return;
    }
    if (mode === 'signup' && !data.session) {
      setMessage('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.');
    }
  }

  return (
    <main className="login">
      <div className="login__hero">
        {/* 나비넥타이 멜빵 의상 + 브라운 레이스업 부츠. 앱과 같은 레이어 규칙이라 부츠가 의상 위에 그려진다 */}
        <div className="login__hom">
          <IdleAvatar wear={LOGIN_OUTFIT} />
        </div>
        <Brand />
        <p className="login__lead">내가 가진 옷만으로, AI가 오늘의 코디를 골라 줘요.</p>
      </div>

      <form className="card login__form" onSubmit={submit}>
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'signin'} onClick={() => setMode('signin')}>
            로그인
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} onClick={() => setMode('signup')}>
            회원가입
          </button>
        </div>
        <label className="field">
          <span>이메일</span>
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>비밀번호</span>
          <input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            minLength={6}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {message && <p className="form-msg">{message}</p>}
        <button className="btn btn--primary btn--block" disabled={busy}>
          {busy ? '잠시만요…' : mode === 'signin' ? '로그인' : '가입하고 시작하기'}
        </button>
        {mode === 'signup' && <p className="hint">가입하면 아이템 {CATALOG.length}개가 담긴 옷장이 바로 지급돼요.</p>}
      </form>
    </main>
  );
}

function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 맞지 않아요.';
  if (/already registered/i.test(msg)) return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (/email not confirmed/i.test(msg)) return '이메일 인증이 아직 끝나지 않았어요. 받은 메일의 링크를 눌러 주세요.';
  if (/password/i.test(msg)) return '비밀번호는 6자 이상이어야 해요.';
  return msg;
}
