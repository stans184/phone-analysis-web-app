import { baseName } from '../common/paths';
import type { GalaxySourceKind } from '../common/types';

/** 'bugreport-…txt', 'dumpstate-…txt', 'dumpState_…log' (dumpstate_log.txt · dumpstate_board.txt 제외) */
const MAIN_NAME = /^(bugreport|dumpstate)[-_].+\.(txt|log)$/i;
const NOT_MAIN = /^dumpstate_(log|board)\b/i;

/** 파일 이름으로 Galaxy 로그 종류를 판별한다 (ZIP 항목·업로드 파일 공용). */
export function classifyGalaxyPath(path: string): GalaxySourceKind | null {
  const name = baseName(path);
  if (!name || name.startsWith('._')) return null;
  if (/^dumpstate_board\.txt$/i.test(name)) return 'dumpstateBoard';
  if (MAIN_NAME.test(name) && !NOT_MAIN.test(name)) return 'bugreport';
  return null;
}

/** 파일 앞부분 텍스트가 bugreport / dumpstate 본문인지 */
export function looksLikeBugreport(head: string): boolean {
  return /^== dumpstate:|Bugreport format version|^------ .+ ------$|^DUMP OF SERVICE |^\[ro\.product\.model\]: \[/m.test(head);
}
