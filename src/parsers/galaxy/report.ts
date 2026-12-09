import { galaxyExpectedParts, galaxyModelFor } from '../../data/deviceModels';
import { collectSensitive } from '../common/field';
import type { HardwareReport, SourceFileInfo } from '../common/types';
import { extractGalaxyBattery } from './battery';
import { extractGalaxyDevice } from './device';
import { extractGalaxyDisplays } from './display';
import { extractGalaxyCameras, extractGalaxyMemory, extractGalaxyStorage } from './parts';
import type { GalaxyScan } from './scanner';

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
  const device = extractGalaxyDevice(scans);
  const model = device.identifier ? galaxyModelFor(device.identifier.value) : null;
  const expected = galaxyExpectedParts(device.identifier?.value);
  const displays = extractGalaxyDisplays(scans, model?.form ?? null);
  const memory = extractGalaxyMemory(scans);
  const storage = extractGalaxyStorage(scans);
  const battery = extractGalaxyBattery(scans);
  const { cameras, sensors, count } = extractGalaxyCameras(scans);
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

  const report: Omit<HardwareReport, 'sensitiveValues'> = {
    schemaVersion: 2,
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
    expected,
    sources: input.sources,
    warnings,
  };
  return { ...report, sensitiveValues: collectSensitive(report) };
}
