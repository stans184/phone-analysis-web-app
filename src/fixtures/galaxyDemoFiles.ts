/**
 * Galaxy 데모·테스트용 가상 bugreport. 모델 코드·시리얼·빌드는 모두 지어낸 값이다 (DEMO 표기 포함).
 * 로그 형식은 AOSP dumpstate 구조를 따르되, 삼성 전용 줄(lcd_type, mSaved* 등)은 공개 자료 기준의 예시다.
 */
import fold8Ultra from './galaxy/bugreport-q8uksx-Fold8Ultra-DEMO.txt?raw';
import s26Ultra from './galaxy/bugreport-pa3qksx-S26Ultra-DEMO.txt?raw';
import board from './galaxy/dumpstate_board.txt?raw';

export const GALAXY_FIXTURES = {
  s26Ultra: { path: 'bugreport-pa3qksx-S26Ultra-DEMO.txt', text: s26Ultra },
  fold8Ultra: { path: 'bugreport-q8uksx-Fold8Ultra-DEMO.txt', text: fold8Ultra },
  board: { path: 'dumpstate_board.txt', text: board },
} as const;

/** 데모는 화면이 둘인 Z Fold8 Ultra (듀얼 디스플레이 ×2 표시 확인용) */
export const GALAXY_DEMO_LABEL = 'bugreport-q8uksx-Fold8Ultra-DEMO (데모)';

export function galaxyDemoInputFiles(): { path: string; blob: Blob }[] {
  return [GALAXY_FIXTURES.fold8Ultra, GALAXY_FIXTURES.board].map((f) => ({ path: f.path, blob: new Blob([f.text], { type: 'text/plain' }) }));
}
