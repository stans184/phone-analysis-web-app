import { describe, expect, it } from 'vitest';
import { GALAXY_DEMO_LABEL, GALAXY_FIXTURES, galaxyDemoInputFiles } from '../fixtures/galaxyDemoFiles';
import { buildZip, TrackingBlob } from '../test-utils/zipBuilder';
import { analyzeGalaxyFiles, analyzeGalaxyZip, type AnalyzeProgress } from './pipeline';

const noop = () => undefined;
const MAIN = 'bugreport-pa3qksx-BP4A.251105.006-2026-12-01-09-00-12.txt';
/** 압축이 거의 안 되는 큰 항목 — 이 범위는 읽히면 안 된다 */
const junk = new Uint8Array(2 * 1024 * 1024).map((_, i) => (i * 2654435761) >>> 24);

function miniBugreportZip(options: { zip64?: boolean; withPointer?: boolean } = {}) {
  return buildZip(
    [
      { name: 'version.txt', data: '2.0', method: 0 },
      ...(options.withPointer === false ? [] : [{ name: 'main_entry.txt', data: MAIN }]),
      { name: 'FS/data/misc/logd/logcat.01', data: junk, method: 0 },
      { name: MAIN, data: GALAXY_FIXTURES.s26Ultra.text, descriptor: true },
      { name: 'dumpstate_log.txt', data: 'dumpstate 자체 로그' },
      { name: 'proto/activity.proto', data: junk.slice(0, 4096), method: 0 },
    ],
    { zip64: options.zip64 },
  );
}

describe('analyzeGalaxyZip (bugreport .zip)', () => {
  it('필요한 항목만 읽고 S26 Ultra 결과를 낸다', async () => {
    const { bytes, dataRanges } = miniBugreportZip();
    const file = new TrackingBlob([bytes as BlobPart]);
    const progress: AnalyzeProgress[] = [];
    const r = await analyzeGalaxyZip(file, 'bugreport.zip', (p) => progress.push(p));

    expect(r.platform).toBe('galaxy');
    expect(r.device.marketingName?.value).toBe('Galaxy S26 Ultra');
    expect(r.batteries[0].healthPercent?.value).toBe(87);
    expect(r.sources.map((s) => [s.path, s.kind, s.status])).toEqual([[MAIN, 'bugreport', 'parsed']]);
    expect(r.inputLabel).toBe('bugreport.zip');

    // 큰 로그 묶음·proto 항목의 데이터 범위는 한 번도 읽지 않았다
    for (const name of ['FS/data/misc/logd/logcat.01', 'proto/activity.proto']) {
      const [start, end] = dataRanges[name];
      expect(file.ranges.some(([a, b]) => a < end && b > start)).toBe(false);
    }
    const reading = progress.filter((p) => p.phase === 'reading');
    expect(reading.at(-1)!.bytesRead).toBe(reading.at(-1)!.totalBytes);
    expect(reading.at(-1)!.totalBytes).toBeLessThan(junk.length / 4);
    expect(progress.at(-1)?.phase).toBe('analyzing');
  });

  it('main_entry.txt 가 없어도 이름 규칙으로 본문을 찾는다 · ZIP64 도 같은 결과', async () => {
    for (const opts of [{ withPointer: false }, { zip64: true }]) {
      const { bytes } = miniBugreportZip(opts);
      const r = await analyzeGalaxyZip(new Blob([bytes as BlobPart]), 'b.zip', noop);
      expect(r.device.identifier?.value).toBe('SM-S948N');
      expect(r.storage.vendor?.value.vendorId).toBe('samsung');
    }
  });

  it('SysDump(dumpState_*.log) ZIP 과 dumpstate_board.txt', async () => {
    const { bytes } = buildZip([
      { name: 'dumpState_SM-F976N_20261201.log', data: GALAXY_FIXTURES.fold8Ultra.text },
      { name: 'dumpstate_board.txt', data: GALAXY_FIXTURES.board.text },
    ]);
    const r = await analyzeGalaxyZip(new Blob([bytes as BlobPart]), 'dumpState.zip', noop);
    expect(r.displays).toHaveLength(2);
    expect(r.memory.vendor?.value.vendorId).toBe('micron');
    expect(r.sources.map((s) => s.kind)).toEqual(['bugreport', 'dumpstateBoard']);
  });

  it('bugreport 본문이 없는 ZIP 은 명확한 에러', async () => {
    const { bytes } = buildZip([{ name: 'photos/a.jpg', data: junk.slice(0, 100), method: 0 }]);
    await expect(analyzeGalaxyZip(new Blob([bytes as BlobPart]), 'x.zip', noop)).rejects.toThrow('bugreport 본문');
  });
});

describe('analyzeGalaxyFiles (텍스트)', () => {
  it('데모 파일(Fold8 Ultra + board)', async () => {
    const r = await analyzeGalaxyFiles(galaxyDemoInputFiles(), GALAXY_DEMO_LABEL, noop, { demo: true });
    expect(r.demo).toBe(true);
    expect(r.device.marketingName?.value).toBe('Galaxy Z Fold8 Ultra');
    expect(r.displays.map((d) => d.role)).toEqual(['main', 'cover']);
  });

  it('이름이 규칙과 달라도 내용으로 판별한 kind 를 따른다', async () => {
    const r = await analyzeGalaxyFiles([{ path: 'galaxy-log.txt', blob: new Blob([GALAXY_FIXTURES.s26Ultra.text]), kind: 'bugreport' }], 'x', noop);
    expect(r.device.identifier?.value).toBe('SM-S948N');
  });

  it('본문이 둘이면 큰 쪽만 분석하고 나머지는 제외 표시', async () => {
    const r = await analyzeGalaxyFiles(
      [
        { path: 'bugreport-small.txt', blob: new Blob(['== dumpstate: x']) },
        { path: 'bugreport-big.txt', blob: new Blob([GALAXY_FIXTURES.s26Ultra.text]) },
      ],
      'x',
      noop,
    );
    expect(r.sources.find((s) => s.path === 'bugreport-small.txt')?.status).toBe('ignored');
    expect(r.device.identifier?.value).toBe('SM-S948N');
  });
});
