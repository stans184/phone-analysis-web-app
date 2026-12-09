/**
 * iPhone 타일 5: AP · 통신 칩.
 * - AP: IODeviceTree 의 칩 코드(compatible 'arm-io,t8140' · platform-name · chip-id) → Apple 칩 표
 * - 코어: sysctl hw.perflevel0/1.physicalcpu (P/E) → hw.ncpu → 칩 표
 * - 모뎀 · Wi-Fi: ioreg 노드 이름·클래스 → 못 찾으면 모델 사양표 (추정)
 */
import { APPLE_CHIPS, appleChipKey, appleChipName, IPHONE_RADIOS } from '../../../data/chipModels';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import { ioToStrings, ioToNumber, parseIOValue } from '../ioreg/valueParser';
import type { IoregNode } from '../ioreg/scanner';
import type { SysctlResult } from '../supplementary/sysctl';
import type { ChipInfo, CpuCores, Evidence, Field, SocInfo, SocSection } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';

export function nodeEvidence(file: string, node: IoregNode): Evidence {
  return { file, line: node.line, text: node.text, context: node.nodePath };
}

export function nodesOf(ioreg: IoregSource[], test: (node: IoregNode) => boolean): { file: string; node: IoregNode }[] {
  const out: { file: string; node: IoregNode }[] = [];
  for (const source of ioreg) for (const node of source.nodes ?? []) if (test(node)) out.push({ file: source.file, node });
  return out;
}

function apField(ioreg: IoregSource[], identifier: string | undefined): Field<SocInfo> | undefined {
  const candidates: Field<SocInfo>[] = [];
  const keys: readonly string[] = [...IOREG_KEYS.modelId, ...IOREG_KEYS.platformName, ...IOREG_KEYS.chipId];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, keys))) {
    const value = parseIOValue(hit.raw);
    const texts = [...ioToStrings(value)];
    // chip-id 는 숫자(0x8140)로 나오기도 한다
    const num = hit.key === 'chip-id' ? ioToNumber(value) : null;
    if (num !== null && num >= 0x8000 && num <= 0x8fff) texts.push(`t${num.toString(16)}`);
    for (const text of texts) {
      const key = appleChipKey(text);
      if (!key) continue;
      const name = appleChipName(key, identifier);
      const chip = APPLE_CHIPS[key];
      candidates.push(
        makeField<SocInfo>(
          { vendorId: 'apple', name, code: key.toUpperCase() },
          'derived',
          [hitEvidence(source.file, hit)],
          `${hit.key} "${text}" → 칩 코드 ${key.toUpperCase()} → ${name} (Apple 칩 코드표${chip.note ? `, ${chip.note}` : ''})`,
        ),
      );
      break;
    }
  }
  return chooseField(candidates);
}

function coresField(sysctl: SysctlResult | null, chipKey: string | null, apEvidence: Evidence[]): Field<CpuCores> | undefined {
  const num = (k: string) => {
    const v = sysctl?.values[k];
    return v && /^\d+$/.test(v.value.trim()) ? { n: Number(v.value.trim()), evidence: v.evidence } : null;
  };
  const p = num('hw.perflevel0.physicalcpu');
  const e = num('hw.perflevel1.physicalcpu');
  if (p && e) {
    return makeField<CpuCores>({ total: p.n + e.n, layout: `${p.n}P + ${e.n}E` }, 'derived', [p.evidence, e.evidence], 'sysctl 성능 코어(perflevel0) + 효율 코어(perflevel1)');
  }
  const chip = chipKey ? APPLE_CHIPS[chipKey] : undefined;
  const total = num('hw.ncpu') ?? num('hw.physicalcpu');
  if (total) {
    const layout = chip?.cores && chip.cores.total === total.n ? chip.cores.layout : null;
    return makeField<CpuCores>({ total: total.n, layout }, 'confirmed', [total.evidence], layout ? '코어 수는 sysctl, P/E 구성은 칩 사양 기준' : undefined);
  }
  if (chip?.cores) return makeField<CpuCores>({ ...chip.cores }, 'estimated', apEvidence, '칩 사양 기준 코어 구성입니다 (sysctl 기록 없음).');
  return undefined;
}

/** 모뎀: 베이스밴드 노드·compatible 에서 SDX(Qualcomm) / C1·C2(Apple) 를 찾는다 */
function modemFromLog(ioreg: IoregSource[]): Field<ChipInfo> | undefined {
  const candidates: Field<ChipInfo>[] = [];
  const classify = (text: string): ChipInfo | null => {
    const sdx = /\bsdx(\d{2,3}[a-z]{0,2})\b/i.exec(text);
    if (sdx) {
      const code = `SDX${sdx[1].toUpperCase()}`;
      return { vendorId: 'qualcomm', name: `Qualcomm Snapdragon (${code})`, code };
    }
    const mdm = /\bmdm(\d{4})\b/i.exec(text);
    if (mdm) return { vendorId: 'qualcomm', name: `Qualcomm (MDM${mdm[1]})`, code: `MDM${mdm[1]}` };
    const apple = /\b(C1X|C1|C2)\b/.exec(text);
    if (apple && /baseband|modem/i.test(text)) return { vendorId: 'apple', name: `Apple ${apple[1]}`, code: apple[1] };
    return null;
  };
  for (const { file, node } of nodesOf(ioreg, (n) => /baseband/i.test(n.name) || /baseband/i.test(n.className))) {
    const chip = classify(`${node.name} ${node.className}`);
    if (chip) candidates.push(makeField(chip, 'estimated', [nodeEvidence(file, node)], `베이스밴드 노드 이름 "${node.name}" 으로 판별한 추정값입니다.`));
  }
  for (const { source, hit } of hitsOf(ioreg, (h) => h.key === 'compatible' && /baseband|sdx|mdm/i.test(h.raw))) {
    for (const text of ioToStrings(parseIOValue(hit.raw))) {
      const chip = classify(`${text} baseband`);
      if (chip) {
        candidates.push(makeField(chip, 'derived', [hitEvidence(source.file, hit)], `베이스밴드 노드의 compatible "${text}"`));
        break;
      }
    }
  }
  return chooseField(candidates);
}

/** Wi-Fi/BT: AppleBCMWLAN* 클래스 → Broadcom, AppleN1* → Apple N1 */
function wirelessFromLog(ioreg: IoregSource[]): Field<ChipInfo> | undefined {
  const bcm = nodesOf(ioreg, (n) => /^AppleBCMWLAN/i.test(n.className) || /^AppleBCMWLAN/i.test(n.name));
  if (bcm.length) {
    const { node } = bcm[0];
    return makeField<ChipInfo>(
      { vendorId: 'broadcom', name: 'Broadcom', code: node.className },
      'derived',
      bcm.slice(0, 2).map((b) => nodeEvidence(b.file, b.node)),
      `IOService 의 Wi-Fi 드라이버 클래스 ${node.className} → Broadcom 칩 전용 드라이버`,
    );
  }
  const n1 = nodesOf(ioreg, (n) => /^AppleN1/i.test(n.className) || /^AppleN1/i.test(n.name));
  if (n1.length) {
    const first = n1[0];
    return makeField<ChipInfo>(
      { vendorId: 'apple', name: 'Apple N1', code: first.node.className },
      'estimated',
      [nodeEvidence(first.file, first.node)],
      `노드 클래스 ${first.node.className} 이름으로 판별한 추정값입니다.`,
    );
  }
  return undefined;
}

export function extractIphoneSoc(ioreg: IoregSource[], sysctl: SysctlResult | null, identifier: Field<string> | undefined): SocSection {
  const id = identifier?.value;
  const ap = apField(ioreg.filter((s) => s.kind === 'ioDeviceTree').length ? ioreg.filter((s) => s.kind === 'ioDeviceTree') : ioreg, id);
  const chipKey = ap?.value.code ? ap.value.code.toLowerCase() : null;
  const chip = chipKey ? APPLE_CHIPS[chipKey] : undefined;
  const apEvidence = ap?.evidence.slice(0, 1) ?? [];
  const process = chip ? makeField(chip.process, 'estimated', apEvidence, `칩 코드표 기준 공정 (${chip.note ?? '제조사 발표·보도 기준'})`) : undefined;

  const radios = id ? IPHONE_RADIOS[id] : undefined;
  const specEvidence = identifier?.evidence.slice(0, 1) ?? [];
  const specNote = radios ? `로그에서 칩을 찾지 못해 모델(${id}) 사양표 값을 표시합니다 — ${radios.source}.` : '';
  const modem =
    modemFromLog(ioreg) ??
    (radios?.modem ? makeField<ChipInfo>({ ...radios.modem, code: null }, 'estimated', specEvidence, specNote) : undefined);
  const wireless =
    wirelessFromLog(ioreg) ??
    (radios?.wireless ? makeField<ChipInfo>({ ...radios.wireless, code: null }, 'estimated', specEvidence, specNote) : undefined);

  return { ap, process, cores: coresField(sysctl, chipKey, apEvidence), modem, wireless };
}
