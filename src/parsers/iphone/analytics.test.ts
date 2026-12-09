import { describe, expect, it } from 'vitest';
import analyticsNew from '../../fixtures/sysdiagnose/crashes_and_spins/Analytics-2026-12-01-090012.ips.ca.synced?raw';
import analyticsOld from '../../fixtures/sysdiagnose/crashes_and_spins/Analytics-2026-11-30-090008.ips.ca.synced?raw';
import { scanAnalyticsText } from './analytics';
import { latestByKey, metricKeyOf, parseTimestamp } from './metrics';

const NEW = 'x/Analytics-2026-12-01-090012.ips.ca.synced';
const OLD = 'x/Analytics-2026-11-30-090008.ips.ca.synced';

describe('Analytics NDJSON', () => {
  it('헤더에서 iOS 버전과 빌드를 읽는다', () => {
    const r = scanAnalyticsText(NEW, analyticsNew);
    expect(r.osVersion).toMatchObject({ version: '26.1', build: '23B85' });
    expect(r.osVersion?.evidence.line).toBe(1);
  });

  it('last_value_ 접두사 키를 읽고 min_value_ 같은 다른 집계는 무시한다', () => {
    const r = scanAnalyticsText(NEW, analyticsNew);
    const cycle = r.samples.filter((s) => s.key === 'cycleCount');
    expect(cycle.map((s) => s.value).sort()).toEqual([311, 5]);
    expect(r.samples.some((s) => s.value === 300)).toBe(false);
    const latest = latestByKey(r.samples);
    // 배터리 레코드(rank 1)의 값이 무관한 이벤트의 같은 이름 키보다 우선
    expect(latest.cycleCount?.value).toBe(311);
    expect(latest.maximumFcc?.value).toBe(4712);
    expect(latest.maximumCapacityPercent?.value).toBe(89);
    expect(latest.cycleCount?.evidence.context).toBe('레코드: BatteryConfigValueHistogramFinal_V2');
    expect(latest.cycleCount?.timestamp).toBe(Date.UTC(2026, 11, 1));
  });

  it('깨진 줄은 세고 정규식으로 다시 훑는다', () => {
    const r = scanAnalyticsText(NEW, analyticsNew);
    expect(r.badLines).toBe(1);
    expect(r.jsonLines).toBe(6);
  });

  it('여러 파일 중 가장 최신 기록을 고른다', () => {
    const samples = [...scanAnalyticsText(OLD, analyticsOld).samples, ...scanAnalyticsText(NEW, analyticsNew).samples];
    const latest = latestByKey(samples);
    expect(latest.nominalChargeCapacity?.value).toBe(4096);
    expect(latest.nominalChargeCapacity?.evidence.file).toBe(NEW);
  });

  it('null 값은 건너뛰고, 긴 줄은 키 주변만 근거로 남긴다', () => {
    const long = JSON.stringify({ message: { pad: 'x'.repeat(2000), last_value_CycleCount: 42, last_value_MaximumFCC: null }, name: 'BatteryConfigValueHistogramFinal_V1' });
    const r = scanAnalyticsText('Analytics-2026-01-01-000000.ips.ca.synced', long);
    expect(r.samples).toHaveLength(1);
    expect(r.samples[0].evidence.text.length).toBeLessThan(260);
    expect(r.samples[0].evidence.text).toContain('"last_value_CycleCount":42');
  });
});

describe('metrics helpers', () => {
  it('키 이름 정규화', () => {
    expect(metricKeyOf('CycleCount')).toBe('cycleCount');
    expect(metricKeyOf('last_value_NominalChargeCapacity')).toBe('nominalChargeCapacity');
    expect(metricKeyOf('max_value_CycleCount')).toBeNull();
    expect(metricKeyOf('MaximumFCC')).toBe('maximumFcc');
    expect(metricKeyOf('Something')).toBeNull();
  });

  it('타임스탬프 형식들', () => {
    expect(parseTimestamp('2026-12-01 09:00:12.00 +0900')).toBe(Date.UTC(2026, 11, 1, 0, 0, 12));
    expect(parseTimestamp('2026-12-01T00:00:00Z')).toBe(Date.UTC(2026, 11, 1));
    expect(parseTimestamp(1796083200)).toBe(1796083200 * 1000);
    expect(parseTimestamp(1796083200123)).toBe(1796083200123);
    expect(parseTimestamp('nope')).toBeNull();
  });
});
