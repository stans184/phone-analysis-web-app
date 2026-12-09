import { useSyncExternalStore } from 'react';
import { getPwaState, subscribePwa } from '../pwa/registerPwa';

export function usePwaStatus() {
  return useSyncExternalStore(subscribePwa, getPwaState, getPwaState);
}
