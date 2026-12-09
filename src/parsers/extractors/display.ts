import { DISPLAY_PANEL_PREFIXES } from '../../data/partMappings';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import { ioToIdentifier, parseIOValue } from '../ioreg/valueParser';
import type { DisplaySection, Field } from '../types';
import { chooseField, hitEvidence, hitsOf, makeField, prefixVendorField, type IoregSource } from './common';

const isPanelKey = (key: string) => keyIn(key, IOREG_KEYS.panelSerial) || /panel-?serial/i.test(key);

export function extractDisplay(ioreg: IoregSource[]): DisplaySection {
  const hits = hitsOf(ioreg, (h) => isPanelKey(h.key)).sort(
    // raw-panel-serial-number 를 가장 신뢰한다.
    (a, b) => Number(b.hit.key === 'raw-panel-serial-number') - Number(a.hit.key === 'raw-panel-serial-number'),
  );
  const candidates: Field<string>[] = [];
  for (const { source, hit } of hits) {
    const serial = ioToIdentifier(parseIOValue(hit.raw));
    if (serial && serial.length >= 3) candidates.push(makeField(serial, 'confirmed', [hitEvidence(source.file, hit)]));
  }
  const panelSerial = chooseField(candidates);
  if (!panelSerial) return {};
  return {
    panelSerial,
    vendor: prefixVendorField(DISPLAY_PANEL_PREFIXES, panelSerial, 3, '패널 시리얼'),
  };
}
