// 아이디 로그인. Supabase Auth는 이메일(또는 전화번호)로만 계정을 만들 수 있어서,
// 아이디를 실제로 메일이 가지 않는 내부 주소로 바꿔 저장한다. 메일 인증은 꺼 두었으므로 메일은 보내지 않는다.
// '.invalid'는 실제로 존재할 수 없도록 예약된 최상위 도메인이다.
export const USERNAME_DOMAIN = 'users.livly-atelier.invalid';

export const USERNAME_RULE = /^[a-z0-9_]{4,20}$/;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function isValidUsername(input: string): boolean {
  return USERNAME_RULE.test(normalizeUsername(input));
}

/** 로그인 입력을 Supabase Auth용 주소로 바꾼다. '@'가 있으면 예전 이메일 계정으로 보고 그대로 쓴다. */
export function toAuthEmail(input: string): string {
  const v = normalizeUsername(input);
  return v.includes('@') ? v : `${v}@${USERNAME_DOMAIN}`;
}

/** 화면에 보여 줄 계정 이름. 아이디 계정은 아이디만, 예전 이메일 계정은 이메일 그대로. */
export function displayAccount(email: string | undefined | null): string {
  if (!email) return '';
  const suffix = `@${USERNAME_DOMAIN}`;
  return email.endsWith(suffix) ? email.slice(0, -suffix.length) : email;
}
