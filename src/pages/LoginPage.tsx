import { useState, type FormEvent } from 'react';
import { Brand } from '../components/ui';
import { supabase } from '../lib/supabase';
import { CATALOG } from '../../shared/catalog';
import { IdleAvatar } from '../components/IdleAvatar';
import { isValidUsername, toAuthEmail } from '../lib/username';

const LOGIN_OUTFIT = { onepiece: 'D07', shoes: 'S01' };

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (mode === 'signup' && !isValidUsername(username)) {
      setMessage('아이디는 영문 소문자, 숫자, 밑줄(_)로 4~20자로 만들어 주세요.');
      return;
    }
    // 아이디는 내부 주소로 바꿔 Supabase Auth에 넘긴다. 로그인에서는 예전 이메일 계정('@' 포함)도 받는다.
    const email = toAuthEmail(username);
    setBusy(true);
    const { data, error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) {
      setMessage(translate(error.message));
      return;
    }
    if (mode === 'signup' && !data.session) {
      setMessage('가입은 완료됐어요. 로그인 탭에서 로그인해 주세요.');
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
          <span>아이디</span>
          <input
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={mode === 'signup' ? 20 : 100}
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          {mode === 'signup' && <small className="field__hint">영문 소문자, 숫자, 밑줄(_)로 4~20자</small>}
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
  if (/invalid login credentials/i.test(msg)) return '아이디 또는 비밀번호가 맞지 않아요.';
  if (/already registered|already exists/i.test(msg)) return '이미 사용 중인 아이디예요. 다른 아이디를 써 주세요.';
  if (/email not confirmed/i.test(msg)) return '계정 확인이 아직 끝나지 않았어요. 잠시 후 다시 시도해 주세요.';
  if (/password/i.test(msg)) return '비밀번호는 6자 이상이어야 해요.';
  if (/rate limit|too many/i.test(msg)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  return '로그인 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}
