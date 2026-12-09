import { describe, expect, it } from 'vitest';
import { GALAXY_FIXTURES } from '../../fixtures/galaxyDemoFiles';
import { formatMemory, formatStorage } from '../../lib/format';
import type { HardwareReport, SourceFileInfo } from '../common/types';
import { normalizeDate } from './common';
import { decodeOneUi } from './device';
import { classifyGalaxyPath, looksLikeBugreport } from './fileClassifier';
import { buildGalaxyReport } from './report';
import { scanGalaxyText, type GalaxyScan } from './scanner';

const source = (path: string, kind: SourceFileInfo['kind'] = 'bugreport'): SourceFileInfo => ({ path, kind, size: 1, lines: 1, hits: 1, status: 'parsed' });

function report(scans: GalaxyScan[]): HardwareReport {
  return buildGalaxyReport({ inputLabel: 't', sources: scans.map((s, i) => source(s.file, i === 0 ? 'bugreport' : 'dumpstateBoard')), scans, now: new Date('2026-12-09T00:00:00Z') });
}

const s26 = () => report([scanGalaxyText(GALAXY_FIXTURES.s26Ultra.text, GALAXY_FIXTURES.s26Ultra.path)]);
const fold = () =>
  report([
    scanGalaxyText(GALAXY_FIXTURES.fold8Ultra.text, GALAXY_FIXTURES.fold8Ultra.path),
    scanGalaxyText(GALAXY_FIXTURES.board.text, GALAXY_FIXTURES.board.path, true),
  ]);

/** 최소 bugreport 조립 도우미 */
function bugreport(parts: { props?: Record<string, string>; services?: Record<string, string>; kernel?: string }): string {
  const lines = ['== dumpstate: 2026-12-01 09:00:00', 'Build: TEST.1'];
  lines.push('------ SYSTEM PROPERTIES (getprop) ------');
  for (const [k, v] of Object.entries(parts.props ?? { 'ro.product.model': 'SM-S948N' })) lines.push(`[${k}]: [${v}]`);
  lines.push("------ 0.01s was the duration of 'SYSTEM PROPERTIES' ------");
  if (parts.kernel) lines.push('------ KERNEL LOG (dmesg) ------', parts.kernel, "------ 0.01s was the duration of 'KERNEL LOG' ------");
  lines.push('------ DUMPSYS (/system/bin/dumpsys) ------');
  for (const [name, body] of Object.entries(parts.services ?? {})) {
    lines.push('-------------------------------------------------------------------------------', `DUMP OF SERVICE ${name}:`, body, `--------- 0.01s was the duration of dumpsys ${name}, ending at: x`);
  }
  return lines.join('\n');
}

describe('Galaxy S26 Ultra (가상 bugreport)', () => {
  const r = s26();

  it('기기 · OS · AP', () => {
    expect(r.platform).toBe('galaxy');
    expect(r.device.identifier?.value).toBe('SM-S948N');
    expect(r.device.marketingName).toMatchObject({ value: 'Galaxy S26 Ultra', confidence: 'derived' });
    expect(r.device.osVersion?.value).toBe('16');
    expect(r.device.uiVersion?.value).toBe('8.5');
    expect(r.device.osBuild?.value).toBe('S948NKSU1AYK7');
    expect(r.device.securityPatch?.value).toBe('2026-11-01');
    expect(r.device.soc?.value).toEqual({ vendorId: 'qualcomm', name: 'Snapdragon 8 Elite Gen 5', code: 'SM8850' });
    expect(r.device.soc?.confidence).toBe('derived');
  });

  it('배터리: ASOC 수명 · 사용량 ÷ 100 사이클 · 최고 온도 · 설계 용량 · 날짜', () => {
    const [b] = r.batteries;
    expect(r.batteries).toHaveLength(1);
    expect(b.healthPercent).toMatchObject({ value: 87, confidence: 'confirmed' });
    expect(b.healthMethod).toBe('asoc');
    expect(b.usageRaw?.value).toBe(41250);
    expect(b.cycleCount).toMatchObject({ value: 412, confidence: 'estimated' });
    expect(b.cycleCount?.note).toContain('41250 ÷ 100');
    expect(b.maxTemperature).toMatchObject({ value: 47.1, confidence: 'derived' });
    expect(b.designCapacity?.value).toBe(5000);
    expect(b.firstUseDate?.value).toBe('2025-02-14');
    expect(b.manufactureDate?.value).toBe('2025-01-05');
  });

  it('메모리 · UFS', () => {
    expect(formatMemory(r.memory.sizeBytes?.value)).toBe('12GB');
    expect(r.memory.vendor?.value).toMatchObject({ vendorId: 'sk-hynix', basis: 'name' });
    expect(r.memory.type?.value).toBe('LPDDR5X');
    expect(r.storage.vendor).toMatchObject({ confidence: 'confirmed', value: { vendorId: 'samsung', code: 'SAMSUNG' } });
    expect(r.storage.model?.value).toBe('KLUHGBR1EA-B0C1');
    expect(r.storage.firmware?.value).toBe('0500');
    expect(formatStorage(r.storage.capacityBytes?.value)).toBe('512GB');
    expect(r.storage.standard?.value).toBe('UFS 4.0');
    expect(r.storage.capacityBytes?.alternates?.length).toBe(1); // 데이터 파티션 크기 (다른 값)
  });

  it('디스플레이: 패널 이름 SDC_ → Samsung Display 추정, 해상도 · 주사율', () => {
    expect(r.displays).toHaveLength(1);
    const [d] = r.displays;
    expect(d.role).toBe('single');
    expect(d.panelId?.value).toBe('SDC_AMB686VN01');
    expect(d.vendor).toMatchObject({ confidence: 'estimated', value: { vendorId: 'samsung', label: 'Samsung Display', basis: 'part' } });
    expect(d.resolution?.value).toBe('1440×3120');
    expect(d.refreshRate?.value).toBe(120);
  });

  it('카메라: 논리 카메라 제외 · 같은 물리 카메라 중복 ID 합침 · 최대 해상도 우선', () => {
    const back = r.cameras.filter((c) => c.role === 'back');
    const front = r.cameras.filter((c) => c.role === 'front');
    expect(back.map((c) => c.megapixels?.value)).toEqual([200, 50, 50, 12]);
    expect(front.map((c) => c.megapixels?.value)).toEqual([12]);
    expect(back[0].megapixels?.note).toContain('16320×12240');
    expect(r.cameras.some((c) => c.key === 'camera 20' || c.key === 'camera 52')).toBe(false);
    expect(r.cameraCount?.value).toBe(7);
    expect(r.cameraSensors.map((s) => [s.name.value, s.vendor.value.vendorId, s.position])).toEqual([
      ['S5KHP9', 'samsung', 'back'],
      ['S5K3LD', 'samsung', 'back'],
      ['IMX854', 'sony', 'back'],
      ['S5K3LU', 'samsung', 'front'],
    ]);
  });

  it('시리얼은 마스킹 대상, 경고 없음, 듀얼 부품 아님', () => {
    expect(r.sensitiveValues).toEqual(['R3DEMO26ULTRA']);
    expect(r.warnings).toEqual([]);
    expect(r.expected).toEqual({ displays: 1, batteries: 1 });
  });
});

describe('Galaxy Z Fold8 Ultra (가상 bugreport + dumpstate_board)', () => {
  const r = fold();

  it('화면 2개: 큰 쪽이 메인(안쪽), 커버는 [sub] 패널 이름', () => {
    expect(r.expected.displays).toBe(2);
    expect(r.displays.map((d) => [d.role, d.roleLabel, d.resolution?.value, d.panelId?.value])).toEqual([
      ['main', '메인 (안쪽)', '2184×1968', 'SDC_AMF800XQ01'],
      ['cover', '커버 (바깥)', '1080×2520', 'SDC_AMB650KT02'],
    ]);
    expect(r.displays.every((d) => d.vendor?.value.vendorId === 'samsung')).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  it('dumpstate_board 의 DRAM · UFS 정보도 합친다', () => {
    expect(r.memory.vendor?.value.vendorId).toBe('micron');
    expect(formatMemory(r.memory.sizeBytes?.value)).toBe('16GB');
    expect(r.storage.vendor?.value.vendorId).toBe('kioxia');
    expect(formatStorage(r.storage.capacityBytes?.value)).toBe('1TB');
    expect(r.storage.standard?.value).toBe('UFS 4.0');
  });

  it('배터리 · 카메라', () => {
    expect(r.batteries[0].healthPercent?.value).toBe(94);
    expect(r.batteries[0].cycleCount?.value).toBe(214);
    expect(r.batteries[0].maxTemperature?.value).toBe(45.2);
    expect(r.cameras.filter((c) => c.role === 'back')).toHaveLength(3);
    expect(r.cameras.filter((c) => c.role === 'front').map((c) => c.megapixels?.value)).toEqual([10, 4.1]);
    expect(r.device.marketingName?.note).toContain('요청 명세 표 기준');
  });
});

describe('Galaxy 추출 세부 규칙', () => {
  it('패널 이름이 없으면 pnpId 로 추정하고, QCM 같은 드라이버 기본값은 제조사로 쓰지 않는다', () => {
    const sdc = report([scanGalaxyText(bugreport({ services: { SurfaceFlinger: 'Display 1 (HWC display 0): port=0 pnpId=SDC displayName=""' } }))]);
    expect(sdc.displays[0].vendor).toMatchObject({ value: { vendorId: 'samsung', basis: 'pnp' }, confidence: 'estimated' });
    const qcm = report([scanGalaxyText(bugreport({ services: { SurfaceFlinger: 'Display 1 (HWC display 0): port=0 pnpId=QCM displayName=""' } }))]);
    expect(qcm.displays[0].vendor?.value.vendorId).toBeNull();
    expect(qcm.displays[0].vendor?.note).toContain('패널 제조사를 뜻하지 않습니다');
  });

  it('SurfaceFlinger 출력 안의 긴 대시 줄은 섹션 끝으로 보지 않는다', () => {
    const body = ['Displays (1 entries)', '-'.repeat(79), 'Display 9 (HWC display 0): port=0 pnpId=BOE displayName=""'].join('\n');
    const r = report([scanGalaxyText(bugreport({ services: { SurfaceFlinger: body } }))]);
    expect(r.displays[0].vendor?.value.vendorId).toBe('boe');
  });

  it('Health HAL 값(사이클 · 설계 µAh · SOH)도 읽는다', () => {
    const body = 'HealthInfo{batteryLevel: 80, batteryCycleCount: 321, batteryFullChargeDesignCapacityUah: 4855000, batteryStateOfHealth: 91}';
    const r = report([scanGalaxyText(bugreport({ services: { 'android.hardware.health.IHealth/default': body } }))]);
    const [b] = r.batteries;
    expect(b.cycleCount).toMatchObject({ value: 321, confidence: 'confirmed' });
    expect(b.designCapacity).toMatchObject({ value: 4855, confidence: 'derived' });
    expect(b.healthPercent?.value).toBe(91);
    expect(b.healthMethod).toBe('state-of-health');
  });

  it('battery 섹션은 있는데 ASOC 가 없으면 경고, 섹션이 없으면 다른 경고', () => {
    const noAsoc = report([scanGalaxyText(bugreport({ services: { battery: 'Current Battery Service state:\n  level: 50' } }))]);
    expect(noAsoc.batteries).toEqual([]);
    expect(noAsoc.warnings.join()).toContain('mSavedBatteryAsoc');
    const none = report([scanGalaxyText(bugreport({}))]);
    expect(none.warnings.join()).toContain('dumpsys battery 섹션이 없습니다');
  });

  it('표에 없는 모델 코드는 원문으로 두고 알린다', () => {
    const r = report([scanGalaxyText(bugreport({ props: { 'ro.product.model': 'SM-A566N' } }))]);
    expect(r.device.identifier?.value).toBe('SM-A566N');
    expect(r.device.marketingName).toBeUndefined();
    expect(r.warnings.join()).toContain('SM-A566N');
  });

  it('하드웨어와 무관한 섹션의 줄(알림·계정 등)은 보관하지 않는다', () => {
    const scan = scanGalaxyText(GALAXY_FIXTURES.s26Ultra.text);
    const kept = JSON.stringify(scan, (_k, v) => (v instanceof Map ? [...v.values()] : v instanceof Set ? [...v] : v));
    expect(kept).not.toContain('com.example.messenger');
    expect(kept).not.toContain('ActivityManager');
  });

  it('UFS vendor 필드가 비어도 모델 번호 명명 규칙으로 추정', () => {
    const r = report([scanGalaxyText(bugreport({ kernel: 'scsi 0:0:0:0: Direct-Access     ???      THGJFGT1E45BAIP  0100 PQ: 0 ANSI: 6' }))]);
    expect(r.storage.vendor).toMatchObject({ confidence: 'estimated', value: { vendorId: 'kioxia', basis: 'part' } });
  });

  it('JEDEC 숫자 ID 로 적힌 DRAM 제조사', () => {
    const r = report([scanGalaxyText(bugreport({ kernel: 'ddr_vendor_id = 0x06' }))]);
    expect(r.memory.vendor).toMatchObject({ confidence: 'derived', value: { vendorId: 'sk-hynix', basis: 'jedec', code: '0x06' } });
  });
});

describe('도우미', () => {
  it('One UI 버전 해석', () => {
    expect(decodeOneUi('80000')).toBe('8.0');
    expect(decodeOneUi('60101')).toBe('6.1.1');
    expect(decodeOneUi('80500')).toBe('8.5');
    expect(decodeOneUi('abc')).toBeNull();
  });

  it('날짜 정규화', () => {
    expect(normalizeDate('20250214')).toBe('2025-02-14');
    expect(normalizeDate('2025.02.14')).toBe('2025-02-14');
    expect(normalizeDate('1739491200')).toBe('2025-02-14');
    expect(normalizeDate('20251399')).toBeNull();
  });

  it('파일 이름 · 내용 판별', () => {
    expect(classifyGalaxyPath('bugreport-pa3qksx-BP4A-2026-12-01-09-00-12.txt')).toBe('bugreport');
    expect(classifyGalaxyPath('log/dumpState_SM-S948N_20261201.log')).toBe('bugreport');
    expect(classifyGalaxyPath('dumpstate-2026-12-01.txt')).toBe('bugreport');
    expect(classifyGalaxyPath('dumpstate_board.txt')).toBe('dumpstateBoard');
    expect(classifyGalaxyPath('dumpstate_log.txt')).toBeNull();
    expect(classifyGalaxyPath('IOService.txt')).toBeNull();
    expect(looksLikeBugreport('== dumpstate: 2026-12-01 09:00:12\nBuild: x')).toBe(true);
    expect(looksLikeBugreport('+-o Root  <class IORegistryEntry>')).toBe(false);
  });
});
