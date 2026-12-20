// 12. 20. 홈 화면에 앱 놓기: 어떤 안내를 보일지(순수 판정)
import { describe, expect, it } from 'vitest';
import { installMode } from '../../src/ui/install.ts';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IOS_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const KAKAO = AND + ' KAKAOTALK 10.8.0';
const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const base = { touch: 0, standalone: false, installed: false, canPrompt: false };

describe('installMode', () => {
  it('홈 화면 앱이거나 방금 설치했으면 아무것도 안 보임', () => {
    expect(installMode({ ...base, ua: AND, canPrompt: true, standalone: true })).toBe('none');
    expect(installMode({ ...base, ua: IOS, installed: true })).toBe('none');
  });
  it('아이폰 사파리는 그림 안내, 아이폰의 다른 브라우저는 없음', () => {
    expect(installMode({ ...base, ua: IOS })).toBe('ios');
    expect(installMode({ ...base, ua: IOS_CHROME })).toBe('none');
  });
  it('설치 창을 쓸 수 있으면 단추, 안드로이드인데 창이 없으면 메뉴 안내', () => {
    expect(installMode({ ...base, ua: AND, canPrompt: true })).toBe('prompt');
    expect(installMode({ ...base, ua: AND })).toBe('manual');
  });
  it('카카오톡 안 브라우저·컴퓨터는 없음', () => {
    expect(installMode({ ...base, ua: KAKAO, canPrompt: true })).toBe('none');
    expect(installMode({ ...base, ua: PC })).toBe('none');
  });
});
