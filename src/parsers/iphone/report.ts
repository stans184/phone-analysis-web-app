import { iphoneExpectedParts } from '../../data/deviceModels';
import { BATTERY_MANUFACTURER_CODES, BATTERY_SERIAL_PREFIXES } from '../../data/partMappings';
import { VENDORS, vendorFromName } from '../../data/vendors';
import { chooseField, collectSensitive, makeField, prefixVendorField } from '../common/field';
import type { BatteryUnit, Field, HardwareReport, SourceFileInfo, VendorMatch } from '../common/types';
import { round1 } from '../common/units';
import type { AnalyticsResult } from './analytics';
import { extractIoregBatteries, type IoregBattery } from './extractors/battery';
import { extractCameras } from './extractors/camera';
import type { IoregSource } from './extractors/common';
import { extractDevice } from './extractors/device';
import { extractDisplays } from './extractors/display';
import { extractMemory } from './extractors/memory';
import { extractStorage } from './extractors/storage';
import { latestByKey, METRIC_LABEL, type BatteryMetricKey, type MetricSample } from './metrics';
import type { BatteryLogResult } from './supplementary/batteryHealthLog';
import type { DisksResult } from './supplementary/disks';
import type { PlistBatteryResult } from './supplementary/plist';
import type { SysctlResult } from './supplementary/sysctl';

/** 파일별 스캔 결과를 모은 분석 입력 (워커 파이프라인이 채운다). */
export interface AnalysisInput {
  inputLabel: string;
  demo?: boolean;
  archiveName?: string;
  sources: SourceFileInfo[];
  ioreg: IoregSource[];
  analytics: AnalyticsResult[];
  batteryLogs: BatteryLogResult[];
  plists: PlistBatteryResult[];
  sysctl: SysctlResult | null;
  disks: DisksResult | null;
  warnings?: string[];
  now?: Date;
}

function sampleField(sample: MetricSample | undefined): Field<number> | undefined {
  if (!sample) return undefined;
  const when = sample.timestamp ? new Date(sample.timestamp).toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : null;
  return makeField(sample.value, 'confirmed', [sample.evidence], when ? `기록 시각 ${when}` : undefined);
}

function batteryVendor(serial: Field<string> | undefined, manufacturer: Field<string> | undefined): Field<VendorMatch> | undefined {
  if (manufacturer) {
    const raw = manufacturer.value;
    const code = BATTERY_MANUFACTURER_CODES[raw.toUpperCase()];
    const byName = vendorFromName(raw);
    if (code || byName) {
      const vendorId = code ? code[0] : byName;
      const label = code ? code[1] : VENDORS[byName!].name;
      return makeField<VendorMatch>(
        { vendorId, label, code: raw, basis: code ? 'prefix' : 'name', source: '배터리 Manufacturer 키' },
        code ? 'estimated' : 'confirmed',
        manufacturer.evidence,
        code ? `Manufacturer 코드 "${raw}" → ${label}` : undefined,
      );
    }
  }
  return serial ? prefixVendorField(BATTERY_SERIAL_PREFIXES, serial, 3, '배터리 시리얼') : undefined;
}

function withHealth(unit: BatteryUnit): BatteryUnit {
  const nominal = unit.nominalChargeCapacity;
  const design = unit.designCapacity;
  if (nominal && design && design.value > 0) {
    unit.healthPercent = makeField(
      round1((nominal.value / design.value) * 100),
      'derived',
      [...nominal.evidence.slice(0, 1), ...design.evidence.slice(0, 1)],
      `${METRIC_LABEL.nominalChargeCapacity} ${nominal.value} ÷ ${METRIC_LABEL.designCapacity} ${design.value} × 100`,
    );
    unit.healthMethod = 'nominal-design';
  }
  return unit;
}

function buildBatteries(input: AnalysisInput): BatteryUnit[] {
  const services = extractIoregBatteries(input.ioreg.filter((s) => s.kind === 'ioService'));
  const analytics = latestByKey(input.analytics.flatMap((a) => a.samples));
  const plist = latestByKey(input.plists.flatMap((p) => p.samples));
  const logs = latestByKey(input.batteryLogs.flatMap((l) => l.samples));
  const dual = services.length > 1;

  return services.map((service: IoregBattery, index) => {
    // 측정 시점 스냅숏인 IOService 를 우선, 그다음 Analytics 최신값 → plist → 로그.
    // Analytics·plist·로그는 어느 배터리 값인지 알 수 없어 배터리가 둘이면 쓰지 않는다.
    const pick = (key: BatteryMetricKey, analyticsFirst = false) => {
      const fromService = service.metrics[key];
      if (dual) return fromService;
      const rest = [sampleField(analytics[key]), sampleField(plist[key]), sampleField(logs[key])];
      return chooseField(analyticsFirst ? [...rest, fromService] : [fromService, ...rest]);
    };
    return withHealth({
      role: dual ? (index === 0 ? 'main' : 'secondary') : 'single',
      roleLabel: dual ? `배터리 ${index + 1}` : '배터리',
      serial: service.serial,
      vendor: batteryVendor(service.serial, service.manufacturer),
      cycleCount: pick('cycleCount'),
      designCapacity: pick('designCapacity'),
      nominalChargeCapacity: pick('nominalChargeCapacity'),
      rawMaxCapacity: pick('rawMaxCapacity'),
      maximumFcc: pick('maximumFcc'),
      // iOS 설정 화면의 '최대 용량' 은 Analytics 가 가장 직접적인 출처
      maximumCapacityPercent: pick('maximumCapacityPercent', true),
    });
  });
}

/** 모든 소스를 병합해 최종 보고서를 만든다 (순수 함수). */
export function buildReport(input: AnalysisInput): HardwareReport {
  const warnings = [...(input.warnings ?? [])];
  const device = extractDevice({
    ioreg: input.ioreg,
    sysctl: input.sysctl,
    analytics: input.analytics,
    archiveName: input.archiveName,
  });
  const displays = extractDisplays(input.ioreg);
  const memory = extractMemory(input.ioreg, input.sysctl);
  const storage = extractStorage(input.ioreg, input.disks);
  const cameras = extractCameras(input.ioreg);
  const batteries = buildBatteries(input);
  const expected = iphoneExpectedParts(device.identifier?.value);
  device.capacityBytes = storage.capacityBytes;

  const has = (kind: SourceFileInfo['kind']) => input.sources.some((s) => s.kind === kind && s.status !== 'ignored');
  if (input.sources.length === 0) {
    warnings.push('분석 대상 파일을 찾지 못했습니다. sysdiagnose 아카이브 또는 IODeviceTree.txt / IOService.txt / Analytics 파일을 넣어 주세요.');
  } else {
    if (!has('ioDeviceTree')) warnings.push('IODeviceTree.txt 가 없어 디스플레이·메모리 정보가 제한됩니다.');
    if (!has('ioService')) warnings.push('IOService.txt 가 없어 배터리 시리얼·카메라·스토리지 정보가 제한됩니다.');
  }
  if (has('ioDeviceTree') && displays.length === 0) {
    warnings.push('패널 시리얼(raw-panel-serial-number)을 찾지 못했습니다. iOS 26 이후 sysdiagnose 에는 이 값이 기록되지 않는 경우가 있습니다.');
  }
  if (batteries.some((b) => b.nominalChargeCapacity && !b.designCapacity)) {
    warnings.push('DesignCapacity 를 찾지 못해 배터리 건강도를 계산할 수 없습니다.');
  }
  if (expected.displays > 1 && displays.length === 1) {
    warnings.push(`이 모델은 화면이 ${expected.displays}개이지만 로그에서 패널 시리얼을 1개만 찾았습니다.`);
  }
  if (expected.batteries > 1 && batteries.length === 1) {
    warnings.push(`이 모델은 배터리가 ${expected.batteries}개이지만 로그에서 배터리 노드를 1개만 찾았습니다.`);
  }
  // 배터리 노드가 없더라도 Analytics 등에서 값을 찾았으면 하나는 남기고, 아무 값도 없으면 빈 목록
  const usefulBatteries = batteries.filter((b) => Object.entries(b).some(([k, v]) => k !== 'role' && k !== 'roleLabel' && v !== undefined));

  const report: Omit<HardwareReport, 'sensitiveValues'> = {
    schemaVersion: 2,
    platform: 'iphone',
    generatedAt: (input.now ?? new Date()).toISOString(),
    demo: input.demo ?? false,
    inputLabel: input.inputLabel,
    device,
    displays,
    memory,
    storage,
    batteries: usefulBatteries,
    cameras,
    cameraSensors: [],
    expected,
    sources: input.sources,
    warnings,
  };
  return { ...report, sensitiveValues: collectSensitive(report) };
}
