import type { IoregHit, IoregNode } from '../ioreg/scanner';
import type { Evidence, SourceKind } from '../../common/types';

export { chooseField, makeField, prefixVendorField } from '../../common/field';

export interface IoregSource {
  file: string;
  kind: Extract<SourceKind, 'ioDeviceTree' | 'ioService'>;
  hits: IoregHit[];
  /** 이름·클래스로 인식하는 관심 노드 (없으면 빈 배열) */
  nodes?: IoregNode[];
}

export function hitEvidence(file: string, hit: IoregHit, text = hit.text): Evidence {
  return { file, line: hit.line, text, context: hit.nodePath || undefined };
}

export function hitsOf(sources: IoregSource[], predicate: (hit: IoregHit, source: IoregSource) => boolean) {
  const out: { source: IoregSource; hit: IoregHit }[] = [];
  for (const source of sources) for (const hit of source.hits) if (predicate(hit, source)) out.push({ source, hit });
  return out;
}
