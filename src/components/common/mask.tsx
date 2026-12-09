import { createContext, useContext } from 'react';
import { createMasker, type Masker } from '../../lib/mask';

/** 화면 전체가 공유하는 마스킹 상태. 기본은 가림. */
export const MaskContext = createContext<Masker>(createMasker([], true));

export function useMask(): Masker {
  return useContext(MaskContext);
}
