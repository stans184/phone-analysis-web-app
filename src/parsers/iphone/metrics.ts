import { normalizeKey } from './ioreg/valueParser';
import type { Evidence } from '../common/types';

/** 여러 소스에서 공통으로 찾는 배터리 수치 */
export type BatteryMetricKey =
  | 'cycleCount'
  | 'designCapacity'
  | 'nominalChargeCapacity'
  | 'rawMaxCapacity'
  | 'maximumFcc'
  | 'maximumCapacityPercent';

export const METRIC_KEYS: readonly BatteryMetricKey[] = [
  'cycleCount',
  'designCapacity',
  'nominalChargeCapacity',
  'rawMaxCapacity',
  'maximumFcc',
  'maximumCapacityPercent',
];

const METRIC_BY_NORMALIZED: Record<string, BatteryMetricKey> = {
  cyclecount: 'cycleCount',
  designcapacity: 'designCapacity',
  nominalchargecapacity: 'nominalChargeCapacity',
  applerawmaxcapacity: 'rawMaxCapacity',
  maximumfcc: 'maximumFcc',
  maximumcapacitypercent: 'maximumCapacityPercent',
};

/** 다른 집계값(min/max/avg 등)은 현재 값이 아니므로 제외한다. */
const OTHER_AGGREGATE = /^(min|max|avg|average|mean|sum|first|count|median)_value_/i;

/**
 * 키 이름을 배터리 수치로 매핑한다. Analytics 의 BatteryConfigValueHistogramFinal 레코드는
 * "last_value_MaximumFCC" 처럼 last_value_ 접두사를 붙여 기록한다.
 */
export function metricKeyOf(key: string): BatteryMetricKey | null {
  if (OTHER_AGGREGATE.test(key)) return null;
  const bare = /^last_value_/i.test(key) ? key.slice('last_value_'.length) : key;
  return METRIC_BY_NORMALIZED[normalizeKey(bare)] ?? null;
}

export const METRIC_LABEL: Record<BatteryMetricKey, string> = {
  cycleCount: 'CycleCount',
  designCapacity: 'DesignCapacity',
  nominalChargeCapacity: 'NominalChargeCapacity',
  rawMaxCapacity: 'AppleRawMaxCapacity',
  maximumFcc: 'MaximumFCC',
  maximumCapacityPercent: 'MaximumCapacityPercent',
};

export interface MetricSample {
  key: BatteryMetricKey;
  value: number;
  /** epoch ms. 알 수 없으면 null */
  timestamp: number | null;
  /** 같은 타임스탬프끼리 비교할 때 쓰는 순서 (파일 내 줄 번호 등) */
  order: number;
  /** 배터리 전용 레코드에서 나온 값이면 1 (다른 이벤트의 같은 이름 키보다 우선) */
  rank?: number;
  evidence: Evidence;
}

/** 키별로 가장 최신 샘플을 고른다: 레코드 우선순위 → 타임스탬프 → 순서. */
export function latestByKey(samples: MetricSample[]): Partial<Record<BatteryMetricKey, MetricSample>> {
  const out: Partial<Record<BatteryMetricKey, MetricSample>> = {};
  for (const s of samples) {
    const cur = out[s.key];
    if (!cur || isNewer(s, cur)) out[s.key] = s;
  }
  return out;
}

function isNewer(a: MetricSample, b: MetricSample): boolean {
  const ra = a.rank ?? 0;
  const rb = b.rank ?? 0;
  if (ra !== rb) return ra > rb;
  const ta = a.timestamp ?? -Infinity;
  const tb = b.timestamp ?? -Infinity;
  if (ta !== tb) return ta > tb;
  return a.order > b.order;
}

/** "2026-12-01 09:15:32.00 +0900", ISO 문자열, epoch(초/밀리초) 를 epoch ms 로. */
export function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value > 1e12) return value; // ms
    if (value > 1e9) return value * 1000; // s
    if (value > 6e8) return (value + 978307200) * 1000; // Apple 기준(2001-01-01) 초
    return null;
  }
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, s, tz] = m;
  let ms = Date.UTC(+y, +mo - 1, +d, +h, +mi, +s);
  if (tz && tz !== 'Z') {
    const sign = tz.startsWith('-') ? -1 : 1;
    const digits = tz.replace(/[+:-]/g, ''); // '-' 를 끝에 둬야 범위([+-:])로 해석되지 않는다
    const offsetMin = +digits.slice(0, 2) * 60 + +digits.slice(2, 4);
    ms -= sign * offsetMin * 60_000;
  }
  return ms;
}

/** 파일명에 들어 있는 날짜 (Analytics-2026-12-01-093012...) */
export function dateFromFileName(name: string): number | null {
  const m = /(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name);
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

/** 긴 줄에서 키 주변만 잘라 근거로 보여 준다. */
export function excerptAround(line: string, needle: string, before = 60, after = 160): string {
  const trimmed = line.trim();
  if (trimmed.length <= before + after) return trimmed;
  const idx = trimmed.indexOf(needle);
  if (idx === -1) return `${trimmed.slice(0, before + after)}…`;
  const start = Math.max(0, idx - before);
  const end = Math.min(trimmed.length, idx + after);
  return `${start > 0 ? '…' : ''}${trimmed.slice(start, end)}${end < trimmed.length ? '…' : ''}`;
}

/**
 * 텍스트 줄에서 "Key": 123 / Key=123 / Key: 123 형태의 배터리 수치를 찾는다.
 * 뒤돌아보기 (?<![A-Za-z_]) 로 키는 단어 시작에서만 시작한다 — 긴 글자 덩어리 안의 모든 위치에서
 * 다시 훑던 제곱 시간 문제(64KB 줄 2초)를 없앤다.
 */
const TEXT_METRIC = /(?<![A-Za-z_])"?([A-Za-z][A-Za-z_]{0,80})"?\s*[:=]\s*"?(-?\d+(?:\.\d+)?)/g;

export function scanMetricText(line: string): { key: BatteryMetricKey; rawKey: string; value: number }[] {
  const out: { key: BatteryMetricKey; rawKey: string; value: number }[] = [];
  TEXT_METRIC.lastIndex = 0;
  for (let m = TEXT_METRIC.exec(line); m; m = TEXT_METRIC.exec(line)) {
    const key = metricKeyOf(m[1]);
    if (key) out.push({ key, rawKey: m[1], value: Number(m[2]) });
  }
  return out;
}
