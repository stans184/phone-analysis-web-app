import { iphoneExpectedParts } from '../../data/deviceModels';
import { BATTERY_MANUFACTURER_CODES, BATTERY_SERIAL_PREFIXES } from '../../data/partMappings';
import { VENDORS, vendorFromName } from '../../data/vendors';
import { chooseField, collectSensitive, makeField, prefixVendorField } from '../common/field';
import { isolate } from '../common/isolate';
import type { BatteryUnit, Field, HardwareReport, SourceFileInfo, VendorMatch } from '../common/types';
import { round1 } from '../common/units';
import type { AnalyticsResult } from './analytics';
import { extractIoregBatteries, type IoregBattery } from './extractors/battery';
import { extractCameras } from './extractors/camera';
import type { IoregSource } from './extractors/common';
import { extractDevice } from './extractors/device';
import { extractDisplays } from './extractors/display';
import { extractMemory } from './extractors/memory';
import { extractIphoneSoc } from './extractors/soc';
import { extractStorage } from './extractors/storage';
import { extractIphoneSystem } from './extractors/system';
import type { PanicRecord } from './supplementary/panic';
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
  /** panic-full-*.ips 앞부분 분석 결과 */
  panics?: PanicRecord[];
  /** crashes_and_spins 폴더를 지나갔는지 (패닉 0건을 '확인' 으로 말할 수 있는지) */
  crashFolderSeen?: boolean;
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
      const label = code ? code[1] : byName ? VENDORS[byName].name : raw;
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

const LIFETIME_UNIT_NOTE = 'AppleSmartBattery LifetimeData 값입니다. iOS 의 단위는 공개 문서가 없어 macOS 관례로 해석했습니다.';

/** LifetimeData 원문 → 화면 단위 (온도 °C, 가동 시간 h, 전류 mA, 전압 mV) */
function lifetimeFields(battery: IoregBattery): Pick<BatteryUnit, 'operatingHours' | 'maxTemperature' | 'minTemperature' | 'maxChargeCurrent' | 'maxPackVoltage'> {
  const life = battery.lifetime;
  // 0.1°C 단위(예: 최고 452)로 보이면 같은 사전의 온도를 모두 ÷10, 그 외는 °C 로 본다.
  // 최저 온도(예: 48)만으로는 단위를 알 수 없어 최고 온도로 판단한다.
  const tenth = Math.abs(life.MaximumTemperature?.value ?? life.MinimumTemperature?.value ?? 0) > 150;
  const temp = (f: Field<number> | undefined, label: string): Field<number> | undefined => {
    if (!f) return undefined;
    return { ...f, value: tenth ? round1(f.value / 10) : f.value, confidence: 'estimated', note: `${label} 원문 ${f.value}${tenth ? ' → 0.1°C 단위로 보고 ÷10' : ' → °C 로 해석'}. ${LIFETIME_UNIT_NOTE}` };
  };
  const hours = life.TotalOperatingTime;
  const asSeconds = hours ? hours.value > 200_000 : false;
  return {
    operatingHours: hours
      ? {
          ...hours,
          value: asSeconds ? Math.round(hours.value / 3600) : hours.value,
          confidence: 'estimated',
          note: `TotalOperatingTime 원문 ${hours.value}${asSeconds ? ' → 초 단위로 보고 ÷3600' : ' → 시간 단위로 해석'}. ${LIFETIME_UNIT_NOTE}`,
        }
      : undefined,
    maxTemperature: temp(life.MaximumTemperature, 'MaximumTemperature'),
    minTemperature: temp(life.MinimumTemperature, 'MinimumTemperature'),
    maxChargeCurrent: life.MaximumChargeCurrent ? { ...life.MaximumChargeCurrent, value: Math.abs(life.MaximumChargeCurrent.value), note: 'LifetimeData MaximumChargeCurrent (mA)' } : undefined,
    maxPackVoltage: life.MaximumPackVoltage ? { ...life.MaximumPackVoltage, note: 'LifetimeData MaximumPackVoltage (mV)' } : undefined,
  };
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
      ...lifetimeFields(service),
    });
  });
}

/** 모든 소스를 병합해 최종 보고서를 만든다 (순수 함수). */
export function buildReport(input: AnalysisInput): HardwareReport {
  const warnings = [...(input.warnings ?? [])];
  // 추출기마다 예외를 격리한다: 하나가 실패해도 나머지 항목은 보여 준다.
  const device = isolate(
    warnings,
    '기기 정보',
    () => extractDevice({ ioreg: input.ioreg, sysctl: input.sysctl, analytics: input.analytics, archiveName: input.archiveName }),
    {},
  );
  const displays = isolate(warnings, '디스플레이', () => extractDisplays(input.ioreg), []);
  const memory = isolate(warnings, '메모리', () => extractMemory(input.ioreg, input.sysctl), {});
  const storage = isolate(warnings, '스토리지', () => extractStorage(input.ioreg, input.disks), {});
  const cameras = isolate(warnings, '카메라', () => extractCameras(input.ioreg), []);
  const batteries = isolate(warnings, '배터리', () => buildBatteries(input), []);
  const soc = isolate(warnings, 'AP · 통신 칩', () => extractIphoneSoc(input.ioreg, input.sysctl, device.identifier), {});
  const system = isolate(warnings, '기기 진단', () => extractIphoneSystem(input.ioreg, input.panics ?? [], input.crashFolderSeen ?? false), { misc: [] });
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
  if (system.panics && system.panics.value.count > 0) {
    warnings.push(`커널 패닉 기록 ${system.panics.value.count}건이 있습니다. 기기 진단 상세를 확인해 주세요.`);
  }
  // 배터리 노드가 없더라도 Analytics 등에서 값을 찾았으면 하나는 남기고, 아무 값도 없으면 빈 목록
  const usefulBatteries = batteries.filter((b) => Object.entries(b).some(([k, v]) => k !== 'role' && k !== 'roleLabel' && v !== undefined));

  const report: Omit<HardwareReport, 'sensitiveValues'> = {
    schemaVersion: 3,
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
    soc,
    system,
    expected,
    sources: input.sources,
    warnings,
  };
  return { ...report, sensitiveValues: collectSensitive(report) };
}
