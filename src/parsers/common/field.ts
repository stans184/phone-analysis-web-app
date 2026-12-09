/** 플랫폼과 무관한 Field 조립 도우미 */
import { matchPrefix, PREFIX_SOURCE_LABEL, type PrefixRule } from '../../data/partMappings';
import { VENDORS, type VendorId } from '../../data/vendors';
import type { Confidence, Evidence, Field, HardwareReport, VendorMatch } from './types';

export function makeField<T>(value: T, confidence: Confidence, evidence: Evidence[], note?: string): Field<T> {
  return note ? { value, confidence, evidence, note } : { value, confidence, evidence };
}

const MAX_EVIDENCE = 6;

function sameEvidence(a: Evidence, b: Evidence): boolean {
  return a.file === b.file && a.line === b.line && a.text === b.text;
}

/**
 * 우선순위 순서로 받은 후보 중 첫 번째를 값으로 쓰고,
 * 같은 값을 가진 다른 소스는 근거로 합치고, 다른 값은 alternates 로 남긴다.
 */
export function chooseField<T>(candidates: (Field<T> | null | undefined)[]): Field<T> | undefined {
  const list = candidates.filter((c): c is Field<T> => c !== null && c !== undefined);
  if (list.length === 0) return undefined;
  const [first, ...rest] = list;
  const primary: Field<T> = { ...first, evidence: [...first.evidence] };
  const alternates = new Map<string, Evidence[]>();
  for (const c of rest) {
    if (String(c.value) === String(primary.value)) {
      for (const e of c.evidence) {
        if (primary.evidence.length < MAX_EVIDENCE && !primary.evidence.some((x) => sameEvidence(x, e))) primary.evidence.push(e);
      }
    } else {
      const key = String(c.value);
      alternates.set(key, [...(alternates.get(key) ?? []), ...c.evidence].slice(0, 3));
    }
  }
  if (alternates.size) primary.alternates = [...alternates].map(([value, evidence]) => ({ value, evidence }));
  return primary;
}

/** 접두 코드 매핑 결과를 VendorMatch 필드로 만든다. 매핑 실패도 '미확인' 으로 남긴다. */
export function prefixVendorField(rules: PrefixRule[], serial: Field<string>, codeLength: number, what: string): Field<VendorMatch> {
  const rule = matchPrefix(rules, serial.value);
  const code = rule ? rule.prefix : serial.value.trim().slice(0, codeLength).toUpperCase();
  const match: VendorMatch = rule
    ? { vendorId: rule.vendorId, label: rule.label, code, basis: 'prefix', source: PREFIX_SOURCE_LABEL[rule.source] }
    : { vendorId: null, label: '미확인', code, basis: 'none' };
  const note = rule
    ? `${what} 앞자리 코드 ${code} → ${rule.label} (${PREFIX_SOURCE_LABEL[rule.source]} 기반 추정${rule.note ? `, ${rule.note}` : ''})`
    : `${what} 코드 ${code} 는 매핑 테이블에 없습니다.`;
  return makeField(match, 'estimated', serial.evidence, note);
}

/** 로그에 적힌 제조사 이름 → VendorMatch (매핑 실패 시 원문을 이름으로) */
export function nameVendorMatch(text: string, id: VendorId | null, source?: string): VendorMatch {
  return { vendorId: id, label: id ? VENDORS[id].name : text, code: text, basis: 'name', source };
}

/** 마스킹 대상(시리얼 등) 원문 값을 모은다. 4자 미만은 오탐이 많아 제외한다. */
export function collectSensitive(report: Omit<HardwareReport, 'sensitiveValues'>, extra: (Field<string> | undefined)[] = []): string[] {
  const fields: (Field<string> | undefined)[] = [
    report.device.serial,
    report.storage.serial,
    ...report.displays.map((d) => d.panelSerial),
    ...report.batteries.map((b) => b.serial),
    ...report.cameras.map((c) => c.serial),
    ...extra,
  ];
  const values = new Set<string>();
  for (const f of fields) {
    if (!f) continue;
    values.add(f.value);
    for (const alt of f.alternates ?? []) values.add(alt.value);
  }
  return [...values].filter((v) => v.length >= 4);
}
