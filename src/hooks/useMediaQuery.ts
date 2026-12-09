import { useCallback, useSyncExternalStore } from 'react';

/** 미디어 쿼리 구독. 회전·창 크기 변경 때 다시 그리되, 컴포넌트 상태는 그대로 둔다. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (notify: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
