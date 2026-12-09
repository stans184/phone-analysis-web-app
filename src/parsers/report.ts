import { BATTERY_MANUFACTURER_CODES, BATTERY_SERIAL_PREFIXES } from '../data/partMappings';
import { VENDORS, vendorFromName } from '../data/vendors';
import type { AnalyticsResult } from './analytics';
import { extractIoregBattery } from './extractors/battery';
import { extractCameras } from './extractors/camera';
import { chooseField, makeField, prefixVendorField, type IoregSource } from './extractors/common';
import { extractDevice } from './extractors/device';
import { extractDisplay } from './extractors/display';
import { extractMemory } from './extractors/memory';
import { extractStorage } from './extractors/storage';
import { latestByKey, METRIC_LABEL, type BatteryMetricKey, type MetricSample } from './metrics';
import type { BatteryLogResult } from './supplementary/batteryHealthLog';
import type { DisksResult } from './supplementary/disks';
import type { PlistBatteryResult } from './supplementary/plist';
import type { SysctlResult } from './supplementary/sysctl';
import type { BatterySection, Field, HardwareReport, SourceFileInfo, VendorMatch } from './types';
import { round1 } from './units';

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

function buildBattery(input: AnalysisInput): BatterySection {
  const service = extractIoregBattery(input.ioreg.filter((s) => s.kind === 'ioService'));
  const analytics = latestByKey(input.analytics.flatMap((a) => a.samples));
  const plist = latestByKey(input.plists.flatMap((p) => p.samples));
  const logs = latestByKey(input.batteryLogs.flatMap((l) => l.samples));

  // 측정 시점 스냅숏인 IOService 를 우선, 그다음 Analytics 최신값 → plist → 로그.
  const pick = (key: BatteryMetricKey, analyticsFirst = false) => {
    const fromService = service.metrics[key];
    const rest = [sampleField(analytics[key]), sampleField(plist[key]), sampleField(logs[key])];
    return chooseField(analyticsFirst ? [...rest, fromService] : [fromService, ...rest]);
  };

  const section: BatterySection = {
    serial: service.serial,
    vendor: batteryVendor(service.serial, service.manufacturer),
    cycleCount: pick('cycleCount'),
    designCapacity: pick('designCapacity'),
    nominalChargeCapacity: pick('nominalChargeCapacity'),
    rawMaxCapacity: pick('rawMaxCapacity'),
    maximumFcc: pick('maximumFcc'),
    // iOS 설정 화면의 '최대 용량' 은 Analytics 가 가장 직접적인 출처
    maximumCapacityPercent: pick('maximumCapacityPercent', true),
  };

  const nominal = section.nominalChargeCapacity;
  const design = section.designCapacity;
  if (nominal && design && design.value > 0) {
    section.healthPercent = makeField(
      round1((nominal.value / design.value) * 100),
      'derived',
      [...nominal.evidence.slice(0, 1), ...design.evidence.slice(0, 1)],
      `${METRIC_LABEL.nominalChargeCapacity} ${nominal.value} ÷ ${METRIC_LABEL.designCapacity} ${design.value} × 100`,
    );
  }
  return section;
}

function collectSensitive(report: Omit<HardwareReport, 'sensitiveValues'>): string[] {
  const fields: (Field<string> | undefined)[] = [
    report.device.serial,
    report.battery.serial,
    report.display.panelSerial,
    report.storage.serial,
    ...report.cameras.map((c) => c.serial),
  ];
  const values = new Set<string>();
  for (const f of fields) {
    if (!f) continue;
    values.add(f.value);
    for (const alt of f.alternates ?? []) values.add(alt.value);
  }
  return [...values].filter((v) => v.length >= 4);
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
  const display = extractDisplay(input.ioreg);
  const memory = extractMemory(input.ioreg, input.sysctl);
  const storage = extractStorage(input.ioreg, input.disks);
  const cameras = extractCameras(input.ioreg);
  const battery = buildBattery(input);
  device.capacityBytes = storage.capacityBytes;

  const has = (kind: SourceFileInfo['kind']) => input.sources.some((s) => s.kind === kind && s.status !== 'ignored');
  if (input.sources.length === 0) {
    warnings.push('분석 대상 파일을 찾지 못했습니다. sysdiagnose 아카이브 또는 IODeviceTree.txt / IOService.txt / Analytics 파일을 넣어 주세요.');
  } else {
    if (!has('ioDeviceTree')) warnings.push('IODeviceTree.txt 가 없어 디스플레이·메모리 정보가 제한됩니다.');
    if (!has('ioService')) warnings.push('IOService.txt 가 없어 배터리 시리얼·카메라·스토리지 정보가 제한됩니다.');
  }
  if (has('ioDeviceTree') && !display.panelSerial) {
    warnings.push('패널 시리얼(raw-panel-serial-number)을 찾지 못했습니다. iOS 26 이후 sysdiagnose 에는 이 값이 기록되지 않는 경우가 있습니다.');
  }
  if (battery.nominalChargeCapacity && !battery.designCapacity) {
    warnings.push('DesignCapacity 를 찾지 못해 배터리 건강도를 계산할 수 없습니다.');
  }

  const report: Omit<HardwareReport, 'sensitiveValues'> = {
    generatedAt: (input.now ?? new Date()).toISOString(),
    demo: input.demo ?? false,
    inputLabel: input.inputLabel,
    device,
    display,
    memory,
    storage,
    battery,
    cameras,
    sources: input.sources,
    warnings,
  };
  return { ...report, sensitiveValues: collectSensitive(report) };
}
