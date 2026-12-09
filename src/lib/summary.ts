import { SOURCE_KIND_LABEL } from '../parsers/common/sources';
import type { BatteryUnit, ChipInfo, Field, HardwareReport, VendorMatch } from '../parsers/common/types';
import { CONFIDENCE_LABEL, formatMah, formatMemory, formatNumber, formatPercent, formatStorage } from './format';
import { createMasker, type Masker } from './mask';
import { buildHeader } from './tiles';

function vendorText(f: Field<VendorMatch> | undefined): string {
  if (!f) return '정보 없음';
  const v = f.value;
  if (!v.vendorId) return v.code ? `미확인 (코드 ${v.code})` : v.label && v.label !== '미확인' ? v.label : '미확인';
  return f.confidence === 'confirmed' ? v.label : `${v.label} (${CONFIDENCE_LABEL[f.confidence]}${v.code ? `, 코드 ${v.code}` : ''})`;
}

function join(parts: (string | null | undefined)[]): string {
  return parts.filter((p): p is string => !!p).join(' · ');
}

const prefix = (count: number, label: string) => (count > 1 ? `[${label}] ` : '');

function batteryLines(b: BatteryUnit, count: number, mask: Masker): string[] {
  const lines: string[] = [];
  const health = b.healthPercent
    ? b.healthMethod === 'asoc'
      ? `배터리 수명(ASOC) ${formatPercent(b.healthPercent.value)}`
      : b.healthMethod === 'state-of-health'
        ? `배터리 수명(SOH) ${formatPercent(b.healthPercent.value)}`
        : `건강도 ${formatPercent(b.healthPercent.value)}(계산)`
    : null;
  const cycles = b.cycleCount
    ? `충전 사이클 ${formatNumber(b.cycleCount.value)}회${b.cycleCount.confidence === 'estimated' ? '(추정, 사용량 ÷ 100)' : ''}`
    : null;
  lines.push(
    `- 배터리: ${prefix(count, b.roleLabel)}${join([
      health,
      b.maximumCapacityPercent ? `iOS 표시 최대 용량 ${formatPercent(b.maximumCapacityPercent.value)}` : null,
      cycles,
      b.maxTemperature ? `최고 온도 ${b.maxTemperature.value}°C${b.maxTemperature.confidence === 'estimated' ? '(추정)' : ''}` : null,
    ]) || '정보 없음'}`,
  );
  const lifetime = join([
    b.minTemperature ? `최저 온도 ${b.minTemperature.value}°C(추정)` : null,
    b.operatingHours ? `총 가동 ${formatNumber(b.operatingHours.value)}시간(추정)` : null,
    b.maxChargeCurrent ? `최대 충전 전류 ${formatNumber(b.maxChargeCurrent.value)}mA` : null,
    b.maxPackVoltage ? `최대 팩 전압 ${formatNumber(b.maxPackVoltage.value)}mV` : null,
  ]);
  if (lifetime) lines.push(`  ${lifetime}`);
  const capacities = join([
    b.designCapacity ? `설계 ${formatMah(b.designCapacity.value)}` : null,
    b.nominalChargeCapacity ? `현재 최대 ${formatMah(b.nominalChargeCapacity.value)}` : null,
    b.maximumFcc ? `MaximumFCC ${formatMah(b.maximumFcc.value)}` : null,
    b.firstUseDate ? `첫 사용 ${b.firstUseDate.value}` : null,
    b.manufactureDate ? `제조 ${b.manufactureDate.value}` : null,
  ]);
  if (capacities) lines.push(`  ${capacities}`);
  if (b.vendor || b.serial) {
    lines.push(`  ${join([b.vendor ? `제조사 ${vendorText(b.vendor)}` : null, b.serial ? `시리얼 ${mask.value(b.serial.value)}` : null])}`);
  }
  return lines;
}

/**
 * 클립보드용 한국어 요약. 화면의 토글과 상관없이 시리얼은 항상 마스킹한다.
 */
export function buildSummaryText(report: HardwareReport): string {
  const mask = createMasker(report.sensitiveValues, true);
  const { device, displays, batteries, memory, storage, cameras } = report;
  const header = buildHeader(report);
  const galaxy = report.platform === 'galaxy';
  const lines: string[] = [];

  lines.push(galaxy ? '[Galaxy 하드웨어 분석 요약]' : '[iPhone 하드웨어 분석 요약]');
  if (report.demo) lines.push('※ 데모(가상) 데이터입니다. 실제 기기 결과가 아닙니다.');
  lines.push('');
  lines.push(
    `- 기기: ${join([
      device.marketingName?.value ?? '모델 미확인',
      device.identifier ? `${device.identifier.value}${device.hardwareModel ? `, ${device.hardwareModel.value}` : ''}` : null,
    ])}`,
  );
  const os = header.os ?? (device.osBuild ? (galaxy ? 'Android' : 'iOS') : null);
  lines.push(
    `- 시스템: ${join([
      os ? `${os}${device.osBuild ? ` (${device.osBuild.value})` : ''}` : null,
      device.securityPatch ? `보안 패치 ${device.securityPatch.value}` : null,
      formatStorage(device.capacityBytes?.value),
    ]) || '정보 없음'}`,
  );
  if (device.serial) lines.push(`- 기기 시리얼: ${mask.value(device.serial.value)}`);

  lines.push('');
  if (!displays.length) lines.push('- 디스플레이: 정보 없음');
  for (const d of displays) {
    lines.push(
      `- 디스플레이: ${prefix(displays.length, d.roleLabel)}${join([
        vendorText(d.vendor),
        d.resolution?.value,
        d.refreshRate ? `${d.refreshRate.value}Hz` : null,
        d.panelId ? `패널 ${d.panelId.value}` : null,
        d.panelSerial ? `패널 시리얼 ${mask.value(d.panelSerial.value)}` : galaxy ? null : '패널 시리얼 없음',
      ])}`,
    );
  }

  if (!batteries.length) lines.push('- 배터리: 정보 없음');
  for (const b of batteries) lines.push(...batteryLines(b, batteries.length, mask));

  lines.push(`- 메모리(DRAM): ${join([memory.vendor ? vendorText(memory.vendor) : null, formatMemory(memory.sizeBytes?.value), memory.type?.value]) || '정보 없음'}`);
  lines.push(
    `- 스토리지(${galaxy ? 'UFS' : 'NAND'}): ${join([
      storage.vendor ? vendorText(storage.vendor) : null,
      formatStorage(storage.capacityBytes?.value),
      storage.standard?.value,
      storage.model?.value,
      storage.cellType?.value,
    ]) || '정보 없음'}`,
  );

  if (cameras.length) {
    const back = cameras.filter((c) => c.role.startsWith('back')).length;
    const front = cameras.filter((c) => c.role.startsWith('front')).length;
    lines.push(`- 카메라: 후면 ${back} · 전면 ${front}`);
    for (const cam of cameras) {
      lines.push(
        `  ${cam.roleLabel}: ${join([
          cam.megapixels ? `${cam.megapixels.value}MP` : null,
          cam.serial ? mask.value(cam.serial.value) : null,
          cam.vendor ? vendorText(cam.vendor) : null,
        ]) || cam.key}`,
      );
    }
  } else {
    lines.push(`- 카메라: ${report.cameraCount ? `카메라 ${report.cameraCount.value}개 (세부 정보 없음)` : '정보 없음'}`);
  }
  if (report.cameraSensors.length) {
    lines.push(`  이미지 센서: ${report.cameraSensors.map((s) => `${s.name.value}(${s.vendor.value.label})`).join(', ')} — 이름 규칙 기반 추정`);
  }

  // 칩 이름 (+ AP 는 칩 코드) + 추정 표시. 모뎀·무선의 code 는 드라이버·속성 원문이라 요약에 넣지 않는다.
  const chip = (f: Field<ChipInfo> | undefined, withCode = false) =>
    f
      ? `${f.value.name}${withCode && f.value.code && !f.value.name.includes(f.value.code) ? ` (${f.value.code})` : ''}${f.confidence === 'estimated' ? '(추정)' : ''}`
      : null;
  const { soc, system } = report;
  lines.push('');
  lines.push(
    `- AP: ${join([
      chip(soc.ap, true),
      soc.process ? `${soc.process.value}${soc.process.confidence === 'estimated' ? '(사양 기준)' : ''}` : null,
      soc.cores ? (soc.cores.value.layout ? `${soc.cores.value.total}코어 ${soc.cores.value.layout}` : `${soc.cores.value.total}코어`) : null,
    ]) || '정보 없음'}`,
  );
  lines.push(`- 통신: ${join([soc.modem ? `모뎀 ${chip(soc.modem)}` : null, soc.wireless ? `Wi-Fi·BT ${chip(soc.wireless)}` : null]) || '정보 없음'}`);
  const panics = system.panics
    ? system.panics.value.count === 0
      ? '커널 패닉 0건'
      : `커널 패닉 ${system.panics.value.count}건${system.panics.value.latest ? ` (최근 ${system.panics.value.latest})` : ''}`
    : '패닉 기록 미확인';
  lines.push(
    `- 진단: ${join([
      panics,
      system.warrantyBit ? `Knox 보증 비트 ${system.warrantyBit.value}` : null,
      system.region ? `판매 지역 ${system.region.value.label ?? system.region.value.code}` : null,
    ])}`,
  );
  if (system.panics?.value.reason) lines.push(`  패닉 원인: ${system.panics.value.reason}`);
  if (system.misc.length) {
    lines.push(`- 기타 하드웨어: ${system.misc.map((m) => (m.vendor?.value.vendorId ? `${m.label}(${m.vendor.value.label}${m.vendor.confidence === 'estimated' ? ', 추정' : ''})` : m.label)).join(', ')}`);
  }

  const used = report.sources.filter((s) => s.status !== 'ignored');
  if (used.length) {
    const counts = new Map<string, number>();
    for (const s of used) counts.set(SOURCE_KIND_LABEL[s.kind], (counts.get(SOURCE_KIND_LABEL[s.kind]) ?? 0) + 1);
    lines.push('');
    lines.push(`분석 소스: ${[...counts].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ')}`);
  }
  lines.push('※ 시리얼은 마스킹되었습니다. 모든 분석은 기기 안(브라우저)에서만 이루어졌습니다.');
  return mask.text(lines.join('\n'));
}
