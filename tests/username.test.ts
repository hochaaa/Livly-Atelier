import { describe, expect, it } from 'vitest';
import { USERNAME_DOMAIN, displayAccount, isValidUsername, toAuthEmail } from '../src/lib/username';

describe('아이디 로그인', () => {
  it('아이디를 내부 주소로 바꾸고, 대문자·공백은 정리한다', () => {
    expect(toAuthEmail(' Livly_01 ')).toBe(`livly_01@${USERNAME_DOMAIN}`);
  });
  it('예전 이메일 계정은 그대로 쓴다', () => {
    expect(toAuthEmail('demo@demo.com')).toBe('demo@demo.com');
  });
  it('아이디 규칙: 영문 소문자·숫자·밑줄 4~20자', () => {
    expect(isValidUsername('hom_99')).toBe(true);
    expect(isValidUsername('abc')).toBe(false);
    expect(isValidUsername('한글아이디')).toBe(false);
    expect(isValidUsername('a'.repeat(21))).toBe(false);
    expect(isValidUsername('hi there')).toBe(false);
  });
  it('화면에는 아이디만 보여 준다', () => {
    expect(displayAccount(`hom_99@${USERNAME_DOMAIN}`)).toBe('hom_99');
    expect(displayAccount('demo@demo.com')).toBe('demo@demo.com');
  });
});
