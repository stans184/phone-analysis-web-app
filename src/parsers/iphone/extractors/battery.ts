import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import type { IoregHit } from '../ioreg/scanner';
import { ioFind, ioToIdentifier, ioToNumber, normalizeKey, parseIOValue } from '../ioreg/valueParser';
import { excerptAround, metricKeyOf, type BatteryMetricKey } from '../metrics';
import type { Field } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';

export interface IoregBattery {
  serial?: Field<string>;
  /** Manufacturer 키 원문 (예: "SMP", "Desay") */
  manufacturer?: Field<string>;
  metrics: Partial<Record<BatteryMetricKey, Field<number>>>;
}

const isBatteryHit = (h: IoregHit) => /battery/i.test(h.className ?? '') || /battery/i.test(h.nodePath);
const SERIAL_KEYS = new Set(['serial', 'batteryserialnumber']);
const MANUFACTURER_KEYS = new Set(['manufacturer', 'batterymanufacturer']);

type BatteryHit = { source: IoregSource; hit: IoregHit };

/** 배터리 값이 직접 달린 노드 (AppleSmartBatteryManager 같은 상위 관리 노드는 제외) */
const BATTERY_NODE_CLASS = /SmartBattery$|^AppleBattery/;

/**
 * IOService 의 AppleSmartBattery 노드(및 중첩 BatteryData 딕셔너리)에서 배터리 값을 뽑는다.
 * 시리얼이 서로 다른 배터리 노드가 둘 이상이면(iPhone Duo 등) 노드마다 따로 돌려준다.
 */
export function extractIoregBatteries(ioreg: IoregSource[]): IoregBattery[] {
  const all = hitsOf(ioreg, isBatteryHit);
  const byNode = new Map<string, BatteryHit[]>();
  for (const item of all) {
    if (!BATTERY_NODE_CLASS.test(item.hit.className ?? '')) continue;
    const id = `${item.source.file}:${item.hit.nodeLine ?? item.hit.nodePath}`;
    byNode.set(id, [...(byNode.get(id) ?? []), item]);
  }
  const perNode = [...byNode.values()].map(collectBattery).filter((b) => b.serial);
  const serials = new Set(perNode.map((b) => b.serial!.value));
  if (perNode.length >= 2 && serials.size === perNode.length) return perNode;
  return [collectBattery(all)];
}

function collectBattery(hits: BatteryHit[]): IoregBattery {
  const serials: Field<string>[] = [];
  const nestedSerials: Field<string>[] = [];
  const manufacturers: Field<string>[] = [];
  const direct: Partial<Record<BatteryMetricKey, Field<number>[]>> = {};
  const nested: Partial<Record<BatteryMetricKey, Field<number>[]>> = {};
  const push = (bag: typeof direct, key: BatteryMetricKey, f: Field<number>) => {
    (bag[key] ??= []).push(f);
  };

  for (const { source, hit } of hits) {
    if (keyIn(hit.key, IOREG_KEYS.batterySerial)) {
      const s = ioToIdentifier(parseIOValue(hit.raw));
      if (s) serials.push(makeField(s, 'confirmed', [hitEvidence(source.file, hit)]));
      continue;
    }
    if (keyIn(hit.key, IOREG_KEYS.batteryManufacturer)) {
      const s = ioToIdentifier(parseIOValue(hit.raw));
      if (s) manufacturers.push(makeField(s.trim(), 'confirmed', [hitEvidence(source.file, hit)]));
      continue;
    }
    const metric = metricKeyOf(hit.key);
    if (metric) {
      const n = ioToNumber(parseIOValue(hit.raw));
      if (n !== null) push(direct, metric, makeField(n, 'confirmed', [hitEvidence(source.file, hit)]));
      continue;
    }
    if (keyIn(hit.key, IOREG_KEYS.batteryData)) {
      const dict = parseIOValue(hit.raw);
      const fullLine = `"${hit.key}" = ${hit.raw}`;
      const wanted = (k: string) =>
        metricKeyOf(k) !== null || SERIAL_KEYS.has(normalizeKey(k)) || MANUFACTURER_KEYS.has(normalizeKey(k));
      for (const found of ioFind(dict, wanted)) {
        const evidence = hitEvidence(source.file, hit, excerptAround(fullLine, `"${found.key}"`));
        evidence.context = `${hit.nodePath} › ${hit.key}.${found.path.join('.')}`;
        if (SERIAL_KEYS.has(normalizeKey(found.key))) {
          const s = ioToIdentifier(found.value);
          if (s) nestedSerials.push(makeField(s, 'confirmed', [evidence]));
          continue;
        }
        if (MANUFACTURER_KEYS.has(normalizeKey(found.key))) {
          const s = ioToIdentifier(found.value);
          if (s) manufacturers.push(makeField(s.trim(), 'confirmed', [evidence]));
          continue;
        }
        const n = ioToNumber(found.value);
        const metric = metricKeyOf(found.key);
        if (metric && n !== null) push(nested, metric, makeField(n, 'confirmed', [evidence]));
      }
    }
  }

  const metrics: IoregBattery['metrics'] = {};
  const keys = new Set([...Object.keys(direct), ...Object.keys(nested)]) as Set<BatteryMetricKey>;
  for (const key of keys) {
    const chosen = chooseField([...(direct[key] ?? []), ...(nested[key] ?? [])]);
    if (chosen) metrics[key] = chosen;
  }
  return {
    serial: chooseField([...serials, ...nestedSerials]),
    manufacturer: chooseField(manufacturers),
    metrics,
  };
}
