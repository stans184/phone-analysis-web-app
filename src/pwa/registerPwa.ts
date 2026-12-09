/**
 * 서비스 워커 등록 (registerType: 'prompt').
 * 인라인 등록 스크립트는 CSP(script-src 'self')에 막히므로 가상 모듈을 번들에 포함해 호출한다.
 */
import { registerSW } from 'virtual:pwa-register';

export interface PwaState {
  supported: boolean;
  /** 모든 파일이 캐시되어 오프라인에서도 열 수 있음 */
  offlineReady: boolean;
  /** 새 버전이 설치되어 새로고침을 기다림 */
  needRefresh: boolean;
  error: boolean;
}

type Listener = (state: PwaState) => void;

let state: PwaState = {
  supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
  offlineReady: false,
  needRefresh: false,
  error: false,
};
const listeners = new Set<Listener>();
let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;
let started = false;

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l(state);
}

export function startPwa() {
  if (started || !state.supported) return;
  started = true;
  if (navigator.serviceWorker.controller) set({ offlineReady: true });
  updateSW = registerSW({
    immediate: true,
    onOfflineReady: () => set({ offlineReady: true }),
    onNeedRefresh: () => set({ needRefresh: true }),
    onRegisteredSW: (_url, registration) => {
      if (registration?.active) set({ offlineReady: true });
    },
    onRegisterError: () => set({ error: true }),
  });
}

export function getPwaState(): PwaState {
  return state;
}

export function subscribePwa(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function applyUpdate() {
  await updateSW?.(true);
}

export function dismissUpdate() {
  set({ needRefresh: false });
}
