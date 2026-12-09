/**
 * iPhone 타일 6: 기기 진단 · 기타 하드웨어.
 * - 커널 패닉: panic-full-*.ips 개수 · 최근 시각 · 원인 한 줄
 * - 출시 정보: IODeviceTree region-info (KH/A) · target-type (D94)
 * - 기타 HW: ioreg 노드 이름·클래스로 인식 (UWB · NFC · Face ID · 햅틱 · 오디오 앰프 · USB-C)
 */
import { appleRegionLabel } from '../../../data/regions';
import { miscChipVendor, MISC_LABEL, MISC_ORDER } from '../../common/misc';
import type { Evidence, Field, MiscHardware, MiscKey, PanicSummary, SystemSection, VendorMatch } from '../../common/types';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import type { IoregNode } from '../ioreg/scanner';
import { ioToIdentifier, ioToStrings, parseIOValue } from '../ioreg/valueParser';
import type { PanicRecord } from '../supplementary/panic';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';
import { nodeEvidence, nodesOf } from './soc';

/** 노드 이름·클래스 → 기타 하드웨어 (먼저 맞는 규칙 하나) */
const MISC_RULES: { key: MiscKey; test: RegExp; label: (node: IoregNode) => string }[] = [
  { key: 'uwb', test: /^rose\b|^AppleRose|^AppleUWB/i, label: (n) => `UWB 칩 노드 ${n.name}` },
  { key: 'nfc', test: /^AppleStockholm|^stockholm\b|^nfc\b|^AppleNFC/i, label: (n) => `NFC 컨트롤러 노드 ${n.className}` },
  { key: 'biometric', test: /^ApplePearl|^pearl\b/i, label: (n) => `Face ID (Pearl) 노드 ${n.className}` },
  { key: 'haptics', test: /^AppleHaptic|haptic|taptic|^AppleVibrator/i, label: (n) => `햅틱 드라이버 ${n.className}` },
  { key: 'audio', test: /cirrus|cs35l\d+|cs42l\d+|^AppleCS\d/i, label: (n) => `오디오 앰프 ${n.className}` },
  { key: 'usb', test: /^IOAccessory|^AppleTypeCPort|^AppleHPM/i, label: (n) => `USB-C 포트 관리자 ${n.className}` },
];

function miscFromNodes(ioreg: IoregSource[]): MiscHardware[] {
  const found = new Map<MiscKey, { file: string; node: IoregNode; label: string }>();
  for (const { file, node } of nodesOf(ioreg, () => true)) {
    for (const rule of MISC_RULES) {
      if (found.has(rule.key)) continue;
      if (rule.test.test(node.name) || rule.test.test(node.className)) {
        found.set(rule.key, { file, node, label: rule.label(node) });
        break;
      }
    }
  }
  const out: MiscHardware[] = [];
  for (const key of MISC_ORDER) {
    const f = found.get(key);
    if (!f) continue;
    const evidence = nodeEvidence(f.file, f.node);
    out.push({
      key,
      label: MISC_LABEL[key],
      detail: makeField(f.label, 'confirmed', [evidence], 'ioreg 에 이 부품의 드라이버 노드가 있습니다.'),
      vendor: miscVendor(key, f.node, evidence),
    });
  }
  return out;
}

/**
 * 기타 부품 제조사.
 * - 오디오 앰프: 노드 이름의 칩 번호(cs35l…)로 판별 (부품 번호 규칙)
 * - NFC: iOS 노드 이름에 칩 번호가 없어 분해 보고 기준 공급사(NXP)를 '추정' 으로 표시
 * - UWB: Apple 자체 칩(U1/U2)
 */
function miscVendor(key: MiscKey, node: IoregNode, evidence: Evidence): Field<VendorMatch> | undefined {
  const chip = /(cs\d{2}l\d{2})/i.exec(`${node.name} ${node.className}`);
  if (chip) {
    const v = miscChipVendor(chip[1]);
    if (v) return makeField(v, 'derived', [evidence], `노드 이름의 칩 번호 ${chip[1].toUpperCase()} → ${v.label} (${v.source})`);
  }
  if (key === 'audio' && /cirrus/i.test(`${node.name} ${node.className}`)) {
    return makeField<VendorMatch>({ vendorId: 'cirrus', label: 'Cirrus Logic', code: null, basis: 'name' }, 'confirmed', [evidence], '드라이버 이름에 Cirrus 가 적혀 있습니다.');
  }
  if (key === 'nfc') {
    return makeField<VendorMatch>(
      { vendorId: 'nxp', label: 'NXP', code: null, basis: 'none' },
      'estimated',
      [evidence],
      'Apple 은 NFC 칩 공급사를 공개하지 않고, 로그에도 칩 번호가 없습니다. 공개 분해 보고에서 확인된 일반적 공급사(NXP)를 표시한 추정값입니다.',
    );
  }
  if (key === 'uwb') {
    return makeField<VendorMatch>({ vendorId: 'apple', label: 'Apple (U1/U2)', code: null, basis: 'none' }, 'estimated', [evidence], 'iPhone 의 UWB 칩은 Apple 자체 설계(U1·U2)로 발표되었습니다.');
  }
  return undefined;
}

function panicField(panics: PanicRecord[], crashFolderSeen: boolean): Field<PanicSummary> | undefined {
  if (!panics.length && !crashFolderSeen) return undefined;
  const sorted = [...panics].sort((a, b) => (b.sortKey ?? -Infinity) - (a.sortKey ?? -Infinity));
  const latest = sorted[0];
  return makeField<PanicSummary>(
    { count: panics.length, latest: latest?.time ?? null, reason: latest?.reason ?? null, files: panics.map((p) => p.file) },
    'confirmed',
    sorted.slice(0, 4).map((p) => p.evidence),
    panics.length
      ? `panic-full 기록 ${panics.length}개. 원인은 가장 최근 기록의 panicString 첫 줄입니다.`
      : 'sysdiagnose 의 crashes_and_spins 폴더에 panic-full 기록이 없습니다 (보관 기간이 지난 기록은 알 수 없음).',
  );
}

export function extractIphoneSystem(ioreg: IoregSource[], panics: PanicRecord[], crashFolderSeen: boolean): SystemSection {
  const regions: Field<{ code: string; label: string | null }>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.regionInfo))) {
    const code = ioToIdentifier(parseIOValue(hit.raw))?.trim();
    if (!code) continue;
    const label = appleRegionLabel(code);
    regions.push(makeField({ code, label }, 'confirmed', [hitEvidence(source.file, hit)], label ? `판매 지역 코드 ${code} → ${label} (Apple 지역 코드표)` : '지역 코드표에 없는 코드입니다.'));
  }
  const boards: Field<string>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.targetType))) {
    const value = ioToStrings(parseIOValue(hit.raw))[0]?.trim();
    if (value) boards.push(makeField(value, 'confirmed', [hitEvidence(source.file, hit)]));
  }
  return {
    panics: panicField(panics, crashFolderSeen),
    region: chooseField(regions),
    boardCode: chooseField(boards),
    misc: miscFromNodes(ioreg),
  };
}
