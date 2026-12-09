import { galaxyExpectedParts, galaxyModelFor } from '../../data/deviceModels';
import { collectSensitive } from '../common/field';
import { isolate } from '../common/isolate';
import type { HardwareReport, SourceFileInfo } from '../common/types';
import { extractGalaxyBattery } from './battery';
import { extractGalaxyDevice } from './device';
import { extractGalaxyDisplays } from './display';
import { extractGalaxyCameras, extractGalaxyMemory, extractGalaxyStorage } from './parts';
import type { GalaxyScan } from './scanner';
import { extractGalaxySoc, extractGalaxySystem } from './system';

export interface GalaxyInput {
  inputLabel: string;
  demo?: boolean;
  sources: SourceFileInfo[];
  /** 본문(bugreport) 스캔이 먼저, dumpstate_board 스캔이 뒤 */
  scans: GalaxyScan[];
  warnings?: string[];
  now?: Date;
}

/** Galaxy 스캔 결과를 공통 스키마 보고서로 만든다 (순수 함수). */
export function buildGalaxyReport(input: GalaxyInput): HardwareReport {
  const { scans } = input;
  const warnings = [...(input.warnings ?? [])];
  // 추출기마다 예외를 격리한다: 하나가 실패해도 나머지 항목은 보여 준다.
  const device = isolate(warnings, '기기 정보', () => extractGalaxyDevice(scans), {});
  const model = device.identifier ? galaxyModelFor(device.identifier.value) : null;
  const expected = galaxyExpectedParts(device.identifier?.value);
  const displays = isolate(warnings, '디스플레이', () => extractGalaxyDisplays(scans, model?.form ?? null), []);
  const memory = isolate(warnings, '메모리', () => extractGalaxyMemory(scans), {});
  const storage = isolate(warnings, '스토리지', () => extractGalaxyStorage(scans), {});
  const battery = isolate(warnings, '배터리', () => extractGalaxyBattery(scans), null);
  const { cameras, sensors, count } = isolate(warnings, '카메라', () => extractGalaxyCameras(scans), { cameras: [], sensors: [], count: undefined });
  const soc = isolate(warnings, 'AP · 통신 칩', () => extractGalaxySoc(scans), {});
  const system = isolate(warnings, '기기 진단', () => extractGalaxySystem(scans), { misc: [] });
  device.capacityBytes = storage.capacityBytes;

  const seen = (section: Parameters<GalaxyScan['sections']['has']>[0]) => scans.some((s) => s.sections.has(section));
  const main = input.sources.filter((s) => s.kind === 'bugreport' && s.status !== 'ignored');
  if (!main.length) {
    warnings.push('bugreport 본문(bugreport-….txt / dumpstate-….txt / dumpState_….log)을 찾지 못했습니다. 버그 신고로 만든 ZIP 이나 텍스트 파일을 넣어 주세요.');
  } else {
    if (!seen('getprop')) warnings.push('SYSTEM PROPERTIES(getprop) 섹션이 없어 모델·OS 정보를 확인하지 못했습니다.');
    if (!seen('battery')) {
      warnings.push('dumpsys battery 섹션이 없습니다. 개발자 옵션 › 버그 신고 › 전체 보고서로 다시 만들어 주세요.');
    } else if (battery?.healthMethod !== 'asoc') {
      warnings.push('mSavedBatteryAsoc 값이 없어 배터리 수명(%)을 표시하지 못했습니다. 기기·One UI 버전에 따라 기록되지 않을 수 있습니다.');
    }
  }
  if (expected.displays > 1 && displays.length === 1) {
    warnings.push(`이 모델은 화면이 ${expected.displays}개이지만 로그에서 1개만 확인했습니다.`);
  }
  if (device.identifier && !model) {
    warnings.push(`모델 코드 ${device.identifier.value} 는 모델명 표에 없어 원문 그대로 표시합니다.`);
  }
  if (system.warrantyBit?.value === '0x1') {
    warnings.push('Knox 보증 비트가 0x1 입니다. 비공식 펌웨어 설치·루팅 기록이 있는 기기입니다.');
  }
  if (system.panics && system.panics.value.count > 0) {
    warnings.push(`커널 로그에서 패닉 흔적 ${system.panics.value.count}건을 찾았습니다. 기기 진단 상세를 확인해 주세요.`);
  }

  const report: Omit<HardwareReport, 'sensitiveValues'> = {
    schemaVersion: 3,
    platform: 'galaxy',
    generatedAt: (input.now ?? new Date()).toISOString(),
    demo: input.demo ?? false,
    inputLabel: input.inputLabel,
    device,
    displays,
    memory,
    storage,
    batteries: battery ? [battery] : [],
    cameras,
    cameraSensors: sensors,
    cameraCount: count,
    soc,
    system,
    expected,
    sources: input.sources,
    warnings,
  };
  return { ...report, sensitiveValues: collectSensitive(report) };
}
