import { SOURCE_KIND_LABEL } from '../parsers/fileClassifier';
import type { Field, HardwareReport, VendorMatch } from '../parsers/types';
import { CONFIDENCE_LABEL, formatMah, formatMemory, formatNumber, formatPercent, formatStorage } from './format';
import { createMasker } from './mask';

function vendorText(f: Field<VendorMatch> | undefined): string {
  if (!f) return '정보 없음';
  const v = f.value;
  if (!v.vendorId) return v.code ? `미확인 (코드 ${v.code})` : '미확인';
  return f.confidence === 'confirmed' ? v.label : `${v.label} (${CONFIDENCE_LABEL[f.confidence]}${v.code ? `, 코드 ${v.code}` : ''})`;
}

function join(parts: (string | null | undefined)[]): string {
  return parts.filter((p): p is string => !!p).join(' · ');
}

/**
 * 클립보드용 한국어 요약. 화면의 토글과 상관없이 시리얼은 항상 마스킹한다.
 */
export function buildSummaryText(report: HardwareReport): string {
  const mask = createMasker(report.sensitiveValues, true);
  const { device, display, battery, memory, storage, cameras } = report;
  const lines: string[] = [];

  lines.push('[iPhone 하드웨어 분석 요약]');
  if (report.demo) lines.push('※ 데모(가상) 데이터입니다. 실제 기기 결과가 아닙니다.');
  lines.push('');
  lines.push(
    `- 기기: ${join([
      device.marketingName?.value ?? '모델 미확인',
      device.identifier ? `${device.identifier.value}${device.hardwareModel ? `, ${device.hardwareModel.value}` : ''}` : null,
    ])}`,
  );
  const os = device.osVersion || device.osBuild ? `iOS ${device.osVersion?.value ?? '?'}${device.osBuild ? ` (${device.osBuild.value})` : ''}` : null;
  lines.push(`- 시스템: ${join([os, formatStorage(device.capacityBytes?.value)]) || '정보 없음'}`);
  if (device.serial) lines.push(`- 기기 시리얼: ${mask.value(device.serial.value)}`);

  lines.push('');
  lines.push(`- 디스플레이: ${join([vendorText(display.vendor), display.panelSerial ? `패널 시리얼 ${mask.value(display.panelSerial.value)}` : '패널 시리얼 없음'])}`);

  const health = battery.healthPercent ? `건강도 ${formatPercent(battery.healthPercent.value)}(계산)` : null;
  lines.push(
    `- 배터리: ${join([
      health,
      battery.maximumCapacityPercent ? `iOS 표시 최대 용량 ${formatPercent(battery.maximumCapacityPercent.value)}` : null,
      battery.cycleCount ? `충전 사이클 ${formatNumber(battery.cycleCount.value)}회` : null,
    ]) || '정보 없음'}`,
  );
  const capacities = join([
    battery.designCapacity ? `설계 ${formatMah(battery.designCapacity.value)}` : null,
    battery.nominalChargeCapacity ? `현재 최대 ${formatMah(battery.nominalChargeCapacity.value)}` : null,
    battery.maximumFcc ? `MaximumFCC ${formatMah(battery.maximumFcc.value)}` : null,
  ]);
  if (capacities) lines.push(`  ${capacities}`);
  if (battery.vendor || battery.serial) {
    lines.push(`  ${join([`제조사 ${vendorText(battery.vendor)}`, battery.serial ? `시리얼 ${mask.value(battery.serial.value)}` : null])}`);
  }

  lines.push(`- 메모리(DRAM): ${join([memory.vendor ? vendorText(memory.vendor) : null, formatMemory(memory.sizeBytes?.value), memory.type?.value]) || '정보 없음'}`);
  lines.push(
    `- 스토리지(NAND): ${join([
      storage.vendor ? vendorText(storage.vendor) : null,
      formatStorage(storage.capacityBytes?.value),
      storage.model?.value,
      storage.cellType?.value,
    ]) || '정보 없음'}`,
  );

  if (cameras.length) {
    lines.push('- 카메라:');
    for (const cam of cameras) lines.push(`  ${cam.roleLabel}: ${mask.value(cam.serial.value)} (${vendorText(cam.vendor)})`);
  } else {
    lines.push('- 카메라: 정보 없음');
  }

  const used = report.sources.filter((s) => s.status !== 'ignored');
  if (used.length) {
    const counts = new Map<string, number>();
    for (const s of used) counts.set(SOURCE_KIND_LABEL[s.kind], (counts.get(SOURCE_KIND_LABEL[s.kind]) ?? 0) + 1);
    lines.push('');
    lines.push(`분석 소스: ${[...counts].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ')}`);
  }
  lines.push('※ 시리얼은 마스킹되었습니다. 모든 분석은 기기 안(브라우저)에서만 이루어졌습니다.');
  return lines.join('\n');
}
