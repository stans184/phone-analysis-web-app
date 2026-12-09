import { DISPLAY_PANEL_PREFIXES } from '../../../data/partMappings';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import { ioToIdentifier, parseIOValue } from '../ioreg/valueParser';
import type { DisplayUnit, Field } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, prefixVendorField, type IoregSource } from './common';

const RAW_KEY = 'raw-panel-serial-number';
const isPanelKey = (key: string) => keyIn(key, IOREG_KEYS.panelSerial) || /panel-?serial/i.test(key);

function unit(panelSerial: Field<string>, index: number, total: number): DisplayUnit {
  return {
    role: total > 1 ? (index === 0 ? 'main' : 'secondary') : 'single',
    roleLabel: total > 1 ? `디스플레이 ${index + 1}` : '디스플레이',
    panelSerial,
    vendor: prefixVendorField(DISPLAY_PANEL_PREFIXES, panelSerial, 3, '패널 시리얼'),
  };
}

/**
 * 패널 시리얼 → 디스플레이 목록.
 * raw-panel-serial-number 가 서로 다른 노드에서 서로 다른 값으로 나오면 화면이 여러 개인 기기(iPhone Duo 등)로 보고
 * 패널마다 따로 만든다. 그 외에는 하나로 합치고, 다른 값은 alternates 로 남긴다.
 */
export function extractDisplays(ioreg: IoregSource[]): DisplayUnit[] {
  const hits = hitsOf(ioreg, (h) => isPanelKey(h.key)).sort(
    (a, b) => Number(b.hit.key === RAW_KEY) - Number(a.hit.key === RAW_KEY), // raw-panel-serial-number 를 가장 신뢰
  );
  const candidates: { field: Field<string>; node: string; raw: boolean }[] = [];
  for (const { source, hit } of hits) {
    const serial = ioToIdentifier(parseIOValue(hit.raw));
    if (serial && serial.length >= 3) {
      candidates.push({ field: makeField(serial, 'confirmed', [hitEvidence(source.file, hit)]), node: hit.nodePath, raw: hit.key === RAW_KEY });
    }
  }
  if (!candidates.length) return [];

  // raw-panel-serial-number 를 값별로 묶는다. 값마다 나온 노드가 서로 겹치지 않을 때만 별개 패널로 본다.
  const byValue = new Map<string, { nodes: Set<string>; fields: Field<string>[] }>();
  for (const c of candidates.filter((c) => c.raw)) {
    const group = byValue.get(c.field.value) ?? { nodes: new Set<string>(), fields: [] };
    group.nodes.add(c.node);
    group.fields.push(c.field);
    byValue.set(c.field.value, group);
  }
  const groups = [...byValue.values()];
  const separate =
    groups.length >= 2 && groups.every((g, i) => groups.every((h, j) => i === j || ![...g.nodes].some((n) => h.nodes.has(n))));
  if (separate) {
    return groups.flatMap((g, i) => {
      const field = chooseField(g.fields);
      return field ? [unit(field, i, groups.length)] : [];
    });
  }

  const panelSerial = chooseField(candidates.map((c) => c.field));
  return panelSerial ? [unit(panelSerial, 0, 1)] : [];
}
