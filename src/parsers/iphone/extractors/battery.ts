import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import type { IoregHit } from '../ioreg/scanner';
import { ioFind, ioToIdentifier, ioToNumber, normalizeKey, parseIOValue } from '../ioreg/valueParser';
import { excerptAround, METRIC_KEYS, metricKeyOf, type BatteryMetricKey } from '../metrics';
import type { Field } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';

/** AppleSmartBattery LifetimeData 의 누적 이력 키 */
export const LIFETIME_KEYS = ['TotalOperatingTime', 'MaximumTemperature', 'MinimumTemperature', 'MaximumChargeCurrent', 'MaximumPackVoltage'] as const;
export type LifetimeKey = (typeof LIFETIME_KEYS)[number];
const LIFETIME_SET = new Set<string>(LIFETIME_KEYS);

export interface IoregBattery {
  serial?: Field<string>;
  /** Manufacturer 키 원문 (예: "SMP", "Desay") */
  manufacturer?: Field<string>;
  metrics: Partial<Record<BatteryMetricKey, Field<number>>>;
  /** LifetimeData 원문 수치 (단위 변환 전) */
  lifetime: Partial<Record<LifetimeKey, Field<number>>>;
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
  const perNode = [...byNode.values()].map(collectBattery).filter((b): b is IoregBattery & { serial: Field<string> } => b.serial !== undefined);
  const serials = new Set(perNode.map((b) => b.serial.value));
  if (perNode.length >= 2 && serials.size === perNode.length) return perNode;
  return [collectBattery(all)];
}

function collectBattery(hits: BatteryHit[]): IoregBattery {
  const serials: Field<string>[] = [];
  const nestedSerials: Field<string>[] = [];
  const manufacturers: Field<string>[] = [];
  const direct: Partial<Record<BatteryMetricKey, Field<number>[]>> = {};
  const nested: Partial<Record<BatteryMetricKey, Field<number>[]>> = {};
  const lifetime: Partial<Record<LifetimeKey, Field<number>[]>> = {};
  const push = (bag: typeof direct, key: BatteryMetricKey, f: Field<number>) => {
    (bag[key] ??= []).push(f);
  };
  const pushLifetime = (key: string, f: Field<number>) => {
    const k = LIFETIME_KEYS.find((x) => x === key);
    if (k) (lifetime[k] ??= []).push(f);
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
    if (LIFETIME_SET.has(hit.key)) {
      const n = ioToNumber(parseIOValue(hit.raw));
      if (n !== null) pushLifetime(hit.key, makeField(n, 'confirmed', [hitEvidence(source.file, hit)]));
      continue;
    }
    if (hit.key === 'LifetimeData') {
      const fullLine = `"${hit.key}" = ${hit.raw}`;
      for (const found of ioFind(parseIOValue(hit.raw), (k) => LIFETIME_SET.has(k), 2)) {
        const n = ioToNumber(found.value);
        if (n === null) continue;
        const evidence = hitEvidence(source.file, hit, excerptAround(fullLine, `"${found.key}"`));
        evidence.context = `${hit.nodePath} › LifetimeData.${found.path.join('.')}`;
        pushLifetime(found.key, makeField(n, 'confirmed', [evidence]));
      }
      continue;
    }
    if (keyIn(hit.key, IOREG_KEYS.batteryData)) {
      const dict = parseIOValue(hit.raw);
      const fullLine = `"${hit.key}" = ${hit.raw}`;
      const wanted = (k: string) =>
        metricKeyOf(k) !== null || SERIAL_KEYS.has(normalizeKey(k)) || MANUFACTURER_KEYS.has(normalizeKey(k)) || LIFETIME_SET.has(k);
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
        if (n !== null && LIFETIME_SET.has(found.key)) {
          pushLifetime(found.key, makeField(n, 'confirmed', [evidence]));
          continue;
        }
        const metric = metricKeyOf(found.key);
        if (metric && n !== null) push(nested, metric, makeField(n, 'confirmed', [evidence]));
      }
    }
  }

  const metrics: IoregBattery['metrics'] = {};
  for (const key of METRIC_KEYS) {
    const chosen = chooseField([...(direct[key] ?? []), ...(nested[key] ?? [])]);
    if (chosen) metrics[key] = chosen;
  }
  const life: IoregBattery['lifetime'] = {};
  for (const key of LIFETIME_KEYS) {
    const chosen = chooseField(lifetime[key] ?? []);
    if (chosen) life[key] = chosen;
  }
  return {
    serial: chooseField([...serials, ...nestedSerials]),
    manufacturer: chooseField(manufacturers),
    metrics,
    lifetime: life,
  };
}
