/**
 * v3 신규 항목: AP · 통신 / 진단 · 기타 / 배터리 LifetimeData — iPhone · Galaxy 공통.
 * 픽스처 형식은 공개 자료를 바탕으로 지어낸 예시다 (실제 기기 로그가 아님).
 */
import { describe, expect, it } from 'vitest';
import { DEMO_FILES, DEMO_ROOT, demoInputFiles } from '../fixtures/demoFiles';
import { GALAXY_FIXTURES } from '../fixtures/galaxyDemoFiles';
import panicNew from '../fixtures/panics/panic-full-2026-11-28-031522.0002.ips?raw';
import panicOld from '../fixtures/panics/panic-full-2026-11-20-101010.0001.ips?raw';
import { buildTiles } from '../lib/tiles';
import { analyzeFiles } from '../worker/pipeline';
import { buildGalaxyReport } from './galaxy/report';
import { scanGalaxyText } from './galaxy/scanner';
import { PANIC_HEAD_BYTES, parsePanicHead, panicReason } from './iphone/supplementary/panic';

const noop = () => undefined;
const textFile = (path: string, text: string) => ({ path, blob: new Blob([text], { type: 'text/plain' }) });
const demoText = (suffix: string) => {
  const f = DEMO_FILES.find((x) => x.path.endsWith(suffix));
  if (!f) throw new Error(`demo file ${suffix} 없음`);
  return f.text;
};

function galaxyReport(text: string) {
  return buildGalaxyReport({
    inputLabel: 't',
    scans: [scanGalaxyText(text, 'bugreport-t.txt')],
    sources: [],
    warnings: [],
  } as unknown as Parameters<typeof buildGalaxyReport>[0]);
}

describe('iPhone 커널 패닉 (panic-full-*.ips)', () => {
  it('헤더 시각과 panicString 첫 줄 원인을 읽는다', () => {
    const r = parsePanicHead('crashes_and_spins/panic-full-2026-11-28-031522.0002.ips', panicNew);
    expect(r.time).toBe('2026-11-28 03:15:22 +0900');
    expect(r.reason).toBe('"watchdog timeout: no checkins from watchdogd in 182 seconds (DEMO)"');
    expect(r.evidence.text).toContain('panicString');
  });

  it('원인 줄의 긴 커널 주소는 줄이고, 헤더가 깨지면 파일 이름 날짜를 쓴다', () => {
    expect(panicReason('panic(cpu 1 caller 0xfffffff02a5b6c7d): AppleARMPMU: unexpected interrupt 0xffffffe1a2b3c4d5\nnext')).toBe(
      'AppleARMPMU: unexpected interrupt 0x…',
    );
    const r = parsePanicHead('panic-full-2026-01-02-030405.ips', 'not json\n{"panicString":"panic(cpu 0 caller 0x1): boom"}');
    expect(r.time).toBe('2026-01-02 03:04:05');
    expect(r.reason).toBe('boom');
  });

  it(`앞 ${PANIC_HEAD_BYTES / 1024}KB 안에 panicString 이 없으면 원인은 비워 둔다 (전체를 읽지 않음)`, async () => {
    const filler = `{"bug_type":"210","timestamp":"2026-11-01 00:00:00.00 +0900"}\n${' '.repeat(PANIC_HEAD_BYTES + 10)}"panicString" : "panic(cpu 0 caller 0x1): late"`;
    const r = await analyzeFiles([...demoInputFiles(), textFile(`${DEMO_ROOT}/crashes_and_spins/panic-full-2026-11-01-000000.ips`, filler)], 'x', noop);
    expect(r.system.panics?.value.count).toBe(1);
    expect(r.system.panics?.value.reason).toBeNull();
  });

  it('패닉 2건: 개수 · 가장 최근 시각 · 원인 · 경고 · 타일 "확인 필요"', async () => {
    const files = [
      ...demoInputFiles(),
      textFile(`${DEMO_ROOT}/crashes_and_spins/panic-full-2026-11-20-101010.0001.ips`, panicOld),
      textFile(`${DEMO_ROOT}/crashes_and_spins/panic-full-2026-11-28-031522.0002.ips`, panicNew),
    ];
    const r = await analyzeFiles(files, 'x', noop);
    expect(r.sources.filter((s) => s.kind === 'panic')).toHaveLength(2);
    expect(r.system.panics?.value).toMatchObject({ count: 2, latest: '2026-11-28 03:15:22 +0900' });
    expect(r.system.panics?.value.reason).toContain('watchdog timeout');
    expect(r.warnings.some((w) => w.includes('커널 패닉 기록 2건'))).toBe(true);
    const tile = buildTiles(r).find((t) => t.key === 'system');
    expect(tile).toMatchObject({ value: '패닉 2건', badge: { kind: 'status', tone: 'warning', label: '확인 필요' } });
  });

  it('crashes_and_spins 폴더가 입력에 없으면 "0건" 이라 말하지 않는다 (미확인)', async () => {
    const r = await analyzeFiles([textFile('IOService.txt', demoText('IOService.txt'))], 'x', noop);
    expect(r.system.panics).toBeUndefined();
    const tile = buildTiles(r).find((t) => t.key === 'system');
    expect(tile).toMatchObject({ value: '패닉 기록 미확인', badge: { kind: 'missing', label: '미확인' } });
  });
});

describe('iPhone AP · 통신', () => {
  it('로그에 모뎀·Wi-Fi 노드가 없으면 모델 사양표 값을 "추정" 으로 표시한다', async () => {
    const r = await analyzeFiles([textFile('IODeviceTree.txt', demoText('IODeviceTree.txt'))], 'x', noop);
    expect(r.soc.ap?.value.name).toBe('A18 Pro');
    expect(r.soc.modem?.confidence).toBe('estimated');
    expect(r.soc.modem?.value.vendorId).toBe('qualcomm');
    expect(r.soc.modem?.note).toContain('사양표');
    expect(r.soc.wireless).toMatchObject({ confidence: 'estimated', value: { vendorId: 'broadcom' } });
    // sysctl 이 없으면 코어 구성도 칩 사양표 기준 (추정)
    expect(r.soc.cores).toMatchObject({ confidence: 'estimated', value: { total: 6, layout: '2P + 4E' } });
  });

  it('AppleN1 노드 → Apple N1 (노드 이름 기반 추정), Apple C1 베이스밴드', async () => {
    const service = demoText('IOService.txt')
      .replace(/AppleBCMWLANBusInterfacePCIe/g, 'AppleN1WLANInterface')
      .replace(/AppleBCMWLANCore/g, 'AppleN1Core')
      .replace('"baseband,sdx71m"', '"baseband,apple-c1"');
    const r = await analyzeFiles([textFile('IOService.txt', service)], 'x', noop);
    expect(r.soc.wireless?.value).toMatchObject({ vendorId: 'apple', name: 'Apple N1' });
    expect(r.soc.wireless?.confidence).toBe('estimated');
  });

  it('LifetimeData TotalOperatingTime 이 초 단위로 보이면 시간으로 바꾼다 (추정 표시)', async () => {
    const service = demoText('IOService.txt').replace('"TotalOperatingTime"=9874', '"TotalOperatingTime"=35546400');
    const r = await analyzeFiles([textFile('IOService.txt', service)], 'x', noop);
    expect(r.batteries[0].operatingHours).toMatchObject({ value: 9874, confidence: 'estimated' });
    expect(r.batteries[0].operatingHours?.note).toContain('초 단위');
  });
});

describe('Galaxy 진단 · AP · 통신', () => {
  const fold = GALAXY_FIXTURES.fold8Ultra.text;

  it('Knox 0x1 과 커널 패닉 흔적: 경고 · 원인 · 타일 "확인 필요"', () => {
    const text = fold
      .replace('[ro.boot.warranty_bit]: [0]', '[ro.boot.warranty_bit]: [1]')
      .replace(
        "------ 0.198s was the duration of 'KERNEL LOG (dmesg)' ------",
        "<0>[ 8123.456789]  [7:  kworker/7:1:  321] Kernel panic - not syncing: Fatal exception in interrupt (DEMO)\n------ 0.198s was the duration of 'KERNEL LOG (dmesg)' ------",
      );
    const r = galaxyReport(text);
    expect(r.system.warrantyBit?.value).toBe('0x1');
    expect(r.system.warrantyBit?.note).toContain('되돌릴 수 없음');
    expect(r.system.panics?.value.count).toBe(1);
    expect(r.system.panics?.value.reason).toContain('Kernel panic - not syncing');
    expect(r.warnings.some((w) => w.includes('Knox'))).toBe(true);
    const tile = buildTiles(r).find((t) => t.key === 'system');
    expect(tile).toMatchObject({ value: '패닉 1건', badge: { kind: 'status', tone: 'warning' } });
    expect(tile?.sub).toContain('Knox 0x1');
  });

  it('Exynos 모델: Shannon 모뎀 · Broadcom Wi-Fi 칩 번호 · Samsung 파운드리', () => {
    const text = fold
      .replace('[ro.soc.manufacturer]: [QTI]', '[ro.soc.manufacturer]: [Samsung]')
      .replace('[ro.soc.model]: [SM8850]', '[ro.soc.model]: [S5E9965]')
      .replace('[ro.boot.baseband]: [msm]', '[ro.boot.baseband]: [shannon5400]')
      .replace('icnss2: WLAN FW ready, chip wcn7880 (FastConnect, DEMO)', 'dhd_attach: bcmdhd attached, chip BCM4390 (DEMO)');
    const r = galaxyReport(text);
    expect(r.soc.ap?.value).toMatchObject({ vendorId: 'exynos', name: 'Exynos 2600' });
    expect(r.soc.process).toMatchObject({ value: 'Samsung 2nm (SF2)', confidence: 'estimated' });
    expect(r.soc.cores?.value).toEqual({ total: 10, layout: '1 + 3 + 6' });
    expect(r.soc.modem?.value.vendorId).toBe('exynos');
    expect(r.soc.wireless?.value).toMatchObject({ vendorId: 'broadcom', name: 'Broadcom BCM4390' });
    expect(buildTiles(r).find((t) => t.key === 'soc')?.vendors.map((v) => v.vendorId)).toEqual(['exynos', 'samsung', 'broadcom']);
  });

  it('커널 로그 구간이 없으면 패닉은 미확인, SSID 가 섞인 Wi-Fi 줄은 보관하지 않는다', () => {
    // 픽스처는 체크아웃 환경에 따라 CRLF 일 수 있다
    const noKernel = fold.replace(/------ KERNEL LOG \(dmesg\) ------[\s\S]*?------ 0\.198s was the duration of 'KERNEL LOG \(dmesg\)' ------\r?\n/, '');
    expect(noKernel).not.toContain('KERNEL LOG');
    expect(galaxyReport(noKernel).system.panics).toBeUndefined();
    const scan = scanGalaxyText(
      fold.replace('icnss2: WLAN FW ready', 'icnss2: connected SSID "MyHomeNet" bssid 12:34:56:78:9a:bc'),
      'bugreport-t.txt',
    );
    expect(scan.wifiChips.every((h) => !/ssid/i.test(h.text))).toBe(true);
  });

  it('최대 충전 전류(mSavedBatteryMaxCurrent)는 mA 절댓값', () => {
    const r = galaxyReport(fold.replace('mSavedBatteryMaxCurrent: 4512', 'mSavedBatteryMaxCurrent: -4512'));
    expect(r.batteries[0].maxChargeCurrent?.value).toBe(4512);
  });
});
