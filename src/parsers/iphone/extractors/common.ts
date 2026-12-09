import type { IoregHit } from '../ioreg/scanner';
import type { Evidence, SourceKind } from '../../common/types';

export { chooseField, makeField, prefixVendorField } from '../../common/field';

export interface IoregSource {
  file: string;
  kind: Extract<SourceKind, 'ioDeviceTree' | 'ioService'>;
  hits: IoregHit[];
}

export function hitEvidence(file: string, hit: IoregHit, text = hit.text): Evidence {
  return { file, line: hit.line, text, context: hit.nodePath || undefined };
}

export function hitsOf(sources: IoregSource[], predicate: (hit: IoregHit, source: IoregSource) => boolean) {
  const out: { source: IoregSource; hit: IoregHit }[] = [];
  for (const source of sources) for (const hit of source.hits) if (predicate(hit, source)) out.push({ source, hit });
  return out;
}
