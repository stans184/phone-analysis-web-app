import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_FILES, DEMO_ROOT, demoInputFiles } from '../fixtures/demoFiles';
import { buildTar, gzipBytes } from '../test-utils/tarBuilder';
import { analyzeArchive, analyzeFiles, type AnalyzeProgress } from './pipeline';
import type { HardwareReport } from '../parsers/common/types';

const noop = () => undefined;

function expectDemoReport(r: HardwareReport) {
  // 기기
  expect(r.device.identifier?.value).toBe('iPhone17,2');
  expect(r.device.marketingName?.value).toBe('iPhone 16 Pro Max');
  expect(r.device.hardwareModel?.value).toBe('D94AP');
  expect(r.device.osVersion?.value).toBe('26.1');
  expect(r.device.osBuild?.value).toBe('23B85');
  expect(r.device.serial?.value).toBe('DEMO7H2KQ1XY');
  // 디스플레이
  expect(r.displays[0].panelSerial?.value).toBe('G9N4283A1QZ2PLK1C+DE14283A1XN7+PROD+8B2E0C11');
  expect(r.displays[0].vendor?.value).toMatchObject({ vendorId: 'samsung', label: 'Samsung Display', code: 'G9N' });
  expect(r.displays[0].vendor?.confidence).toBe('estimated');
  // 메모리
  expect(r.memory.vendor?.value).toMatchObject({ vendorId: 'sk-hynix', basis: 'name' });
  expect(r.memory.sizeBytes?.value).toBe(8 * 1024 ** 3);
  expect(r.memory.type?.value).toBe('LPDDR5X');
  // 스토리지
  expect(r.storage.vendor?.value).toMatchObject({ vendorId: 'kioxia', code: 'Kioxia' });
  expect(r.storage.controller?.value).toBe('Apple');
  expect(r.storage.model?.value).toBe('APPLE SSD AP0256Z');
  expect(r.storage.capacityBytes?.value).toBe(256060514304);
  expect(r.storage.cellType?.value).toBe('TLC (3비트/셀)');
  expect(r.storage.serial?.value).toBe('0ba0168f3d27c9a1'); // USB 기기의 Serial Number 는 걸러짐
  // 배터리
  const b = r.batteries[0];
  expect(b.serial?.value).toBe('F5D4281Q7XK1M9QAJ');
  expect(b.vendor?.value).toMatchObject({ vendorId: 'desay', code: 'F5D', basis: 'prefix' });
  expect(b.cycleCount?.value).toBe(312);
  expect(b.cycleCount?.alternates?.map((a) => a.value)).toEqual(['311', '310']);
  expect(b.designCapacity?.value).toBe(4685);
  expect(b.nominalChargeCapacity?.value).toBe(4090);
  expect(b.rawMaxCapacity?.value).toBe(4061);
  expect(b.maximumFcc?.value).toBe(4712);
  expect(b.maximumCapacityPercent?.value).toBe(89);
  expect(b.maximumCapacityPercent?.evidence.length).toBeGreaterThan(1); // Analytics + plist + log 일치
  expect(b.healthPercent).toMatchObject({ value: 87.3, confidence: 'derived' });
  // 카메라: 같은 시리얼의 문자열/hex 키는 하나로 합쳐진다
  expect(r.cameras.map((c) => c.role)).toEqual(['back-wide', 'back-ultrawide', 'back-tele', 'front', 'front-ir']);
  expect(r.cameras[0].serial?.evidence).toHaveLength(2);
  // 렌즈별 모듈 시리얼 앞 3자리 → 조립사 (명세 제공 코드표 · 추정). 코드표에 없는 DPC 는 미확인
  expect(r.cameras.map((c) => c.vendor?.value.vendorId ?? null)).toEqual(['lg-innotek', 'cowell', 'lg-innotek', 'foxconn', null]);
  expect(r.cameras.every((c) => c.vendor?.confidence === 'estimated')).toBe(true);
  // AP · 통신
  expect(r.soc.ap?.value).toEqual({ vendorId: 'apple', name: 'A18 Pro', code: 'T8140' });
  expect(r.soc.process).toMatchObject({ value: 'TSMC N3E', confidence: 'estimated' });
  expect(r.soc.cores).toMatchObject({ value: { total: 6, layout: '2P + 4E' }, confidence: 'derived' });
  expect(r.soc.modem?.value).toMatchObject({ vendorId: 'qualcomm', code: 'SDX71M' });
  expect(r.soc.wireless?.value.vendorId).toBe('broadcom');
  // 진단 · 기타: crashes_and_spins 폴더를 봤고 panic-full 이 없으니 '0건' 확인
  expect(r.system.panics?.value.count).toBe(0);
  expect(r.system.region?.value).toEqual({ code: 'KH/A', label: '한국' });
  expect(r.system.boardCode?.value).toBe('D94');
  expect(r.system.misc.map((m) => m.key)).toEqual(['uwb', 'nfc', 'biometric', 'haptics', 'audio', 'usb']);
  expect(r.system.misc.find((m) => m.key === 'audio')?.vendor?.value).toMatchObject({ vendorId: 'cirrus', code: 'CS35L27' });
  // LifetimeData (단위 추정)
  expect(b.maxTemperature).toMatchObject({ value: 45.2, confidence: 'estimated' });
  expect(b.minTemperature?.value).toBe(4.8);
  expect(b.operatingHours?.value).toBe(9874);
  expect(b.maxChargeCurrent?.value).toBe(4930);
  expect(b.maxPackVoltage?.value).toBe(4472);
  expect(r.schemaVersion).toBe(3);
  // 민감 값 목록
  expect(r.sensitiveValues).toEqual(
    expect.arrayContaining(['DEMO7H2KQ1XY', 'F5D4281Q7XK1M9QAJ', '0ba0168f3d27c9a1', 'DN84281RGHT1Q4A1H']),
  );
  expect(r.warnings).toEqual([]);
}

describe('analyzeFiles (폴더/개별 파일 경로)', () => {
  it('데모 파일 전체에서 모든 섹션을 추출한다', async () => {
    const progress: AnalyzeProgress[] = [];
    const r = await analyzeFiles(demoInputFiles(), '데모', (p) => progress.push(p), { demo: true });
    expectDemoReport(r);
    expect(r.demo).toBe(true);
    expect(r.sources.map((s) => s.kind).sort()).toEqual(
      ['analytics', 'analytics', 'batteryHealth', 'batteryPlist', 'disks', 'ioDeviceTree', 'ioService', 'sysctl'].sort(),
    );
    expect(progress.at(-1)?.phase).toBe('analyzing');
  });

  it('대상이 아닌 파일은 건너뛰고, 같은 종류의 두 번째 ioreg 파일은 무시한다', async () => {
    const files = [
      ...demoInputFiles(),
      { path: 'other/IOService.txt', blob: new Blob(['"CycleCount" = 1']) },
      { path: 'other/readme.md', blob: new Blob(['hello']) },
    ];
    const r = await analyzeFiles(files, 'x', noop);
    expect(r.batteries[0].cycleCount?.value).toBe(312);
    expect(r.sources.find((s) => s.path === 'other/IOService.txt')?.status).toBe('ignored');
    expect(r.sources.some((s) => s.path === 'other/readme.md')).toBe(false);
  });

  it('Analytics 파일만 있어도 배터리 정보와 경고를 낸다', async () => {
    const only = demoInputFiles().filter((f) => f.path.includes('Analytics-2026-12-01'));
    const r = await analyzeFiles(only, 'x', noop);
    expect(r.batteries[0].maximumFcc?.value).toBe(4712);
    expect(r.batteries[0].cycleCount?.value).toBe(311);
    expect(r.batteries[0].healthPercent).toBeUndefined(); // DesignCapacity 없음
    expect(r.warnings.join('\n')).toContain('DesignCapacity');
    expect(r.warnings.join('\n')).toContain('IODeviceTree.txt');
  });

  it('대상 파일이 하나도 없으면 안내 경고', async () => {
    const r = await analyzeFiles([{ path: 'a.txt', blob: new Blob(['x']) }], 'x', noop);
    expect(r.warnings[0]).toContain('분석 대상 파일을 찾지 못했습니다');
  });
});

describe('analyzeArchive (.tar.gz 스트리밍 경로)', () => {
  const filler = new Uint8Array(3 * 1024 * 1024).map((_, i) => (i * 2654435761) >>> 24);

  async function demoArchive(): Promise<File> {
    const entries = [
      { path: `${DEMO_ROOT}/`, type: 'directory' as const },
      { path: `${DEMO_ROOT}/system_logs.logarchive/0000000000000001.tracev3`, data: filler },
      ...DEMO_FILES.map((f) => ({ path: f.path, data: f.text })),
      { path: `${DEMO_ROOT}/ioreg/._IOService.txt`, data: 'AppleDouble junk' },
    ];
    const gz = await gzipBytes(buildTar(entries));
    return new File([gz as BlobPart], `${DEMO_ROOT}.tar.gz`);
  }

  it('폴더 경로와 같은 결과를 낸다', async () => {
    const file = await demoArchive();
    const progress: AnalyzeProgress[] = [];
    const r = await analyzeArchive(file, file.name, (p) => progress.push(p));
    expectDemoReport(r);
    expect(r.inputLabel).toBe(file.name);
    const reading = progress.filter((p) => p.phase === 'reading');
    expect(reading.at(-1)!.bytesRead).toBeLessThanOrEqual(file.size);
    expect(Math.max(...progress.map((p) => p.matched))).toBe(8);
  });

  it('잘린 아카이브는 읽은 부분까지 분석하고 경고한다', async () => {
    const tar = buildTar(DEMO_FILES.map((f) => ({ path: f.path, data: f.text })));
    // IOService.txt 중간에서 끊는다
    const cut = tar.slice(0, 512 * 3 + new TextEncoder().encode(DEMO_FILES[0].text).length + 4000);
    const file = new File([(await gzipBytes(cut)) as BlobPart], 'cut.tar.gz');
    const r = await analyzeArchive(file, file.name, noop);
    expect(r.device.identifier?.value).toBe('iPhone17,2');
    expect(r.sources.find((s) => s.kind === 'ioService')?.status).toBe('partial');
    expect(r.warnings.join('\n')).toContain('끝까지 읽히지 않았습니다');
  });

  it('gzip 이 깨지면 받은 부분까지 분석하거나, 아무것도 없으면 에러', async () => {
    const gz = await gzipBytes(buildTar([{ path: 'a/IODeviceTree.txt', data: 'x'.repeat(100000) }]));
    const broken = gz.slice(0, 200);
    await expect(analyzeArchive(new File([broken as BlobPart], 'b.tar.gz'), 'b.tar.gz', noop)).resolves.toBeDefined();
    const junk = new Uint8Array([0x1f, 0x8b, 1, 2, 3, 4, 5, 6, 7, 8]);
    await expect(analyzeArchive(new File([junk], 'j.tar.gz'), 'j.tar.gz', noop)).rejects.toThrow();
  });

  it('TAR 가 아닌 파일은 명확한 에러', async () => {
    const notTar = new File([new Uint8Array(2048).fill(65)], 'x.tar');
    await expect(analyzeArchive(notTar, 'x.tar', noop)).rejects.toThrow('TAR 아카이브 형식이 아닙니다');
  });

  it('bsdtar(libarchive)로 만든 실제 아카이브: PAX 긴 경로와 한글 파일명을 처리한다', async () => {
    const bytes = readFileSync(new URL('../fixtures/archives/bsdtar-sample.tar.gz', import.meta.url));
    const file = new File([new Uint8Array(bytes)], 'bsdtar-sample.tar.gz');
    const r = await analyzeArchive(file, file.name, noop);
    const paths = r.sources.map((s) => s.path);
    expect(paths).toContain(`${DEMO_ROOT}/ioreg/IODeviceTree.txt`);
    expect(paths).toContain(
      `${DEMO_ROOT}/logs/very-long-directory-name-for-pax-header-testing/another-very-long-directory-name/BatteryHealth/BatteryHealth.log`,
    );
    expect(r.displays[0].vendor?.value.vendorId).toBe('samsung');
    expect(r.batteries[0].cycleCount?.value).toBe(310);
    expect(r.device.osBuild?.value).toBe('23B85'); // 아카이브 최상위 폴더 이름에서
  });
});
