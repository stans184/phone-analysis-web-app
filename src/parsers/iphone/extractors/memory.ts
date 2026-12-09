import { DRAM_JEDEC_IDS } from '../../../data/partMappings';
import { VENDORS, vendorFromName } from '../../../data/vendors';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import { ioToIdentifier, ioToNumber, ioToString, parseIOValue } from '../ioreg/valueParser';
import type { SysctlResult } from '../supplementary/sysctl';
import type { Field, MemorySection, VendorMatch } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';

/** dram-size 값의 단위를 추정해 바이트로 바꾼다 (GB 정수 / MB 정수 / 바이트). */
export function normalizeDramSize(value: number): { bytes: number; assumed: 'GB' | 'MB' | 'bytes' } {
  if (value <= 64) return { bytes: value * 1024 ** 3, assumed: 'GB' };
  if (value <= 64 * 1024) return { bytes: value * 1024 ** 2, assumed: 'MB' };
  return { bytes: value, assumed: 'bytes' };
}

export function extractMemory(ioreg: IoregSource[], sysctl: SysctlResult | null): MemorySection {
  // 제조사: dram-vendor 문자열 → dram-vendor-id(JEDEC)
  const vendorCandidates: Field<VendorMatch>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.dramVendor))) {
    const text = ioToString(parseIOValue(hit.raw));
    if (!text) continue;
    const id = vendorFromName(text);
    vendorCandidates.push(
      makeField<VendorMatch>(
        { vendorId: id, label: id ? VENDORS[id].name : text, code: text, basis: 'name' },
        'confirmed',
        [hitEvidence(source.file, hit)],
        id ? undefined : `로그의 제조사 문자열 "${text}" 를 매핑하지 못했습니다.`,
      ),
    );
  }
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.dramVendorId))) {
    const num = ioToNumber(parseIOValue(hit.raw));
    if (num === null) continue;
    const id = DRAM_JEDEC_IDS[num & 0xff] ?? null;
    const code = `0x${(num & 0xff).toString(16).padStart(2, '0').toUpperCase()}`;
    vendorCandidates.push(
      makeField<VendorMatch>(
        { vendorId: id, label: id ? VENDORS[id].name : '미확인', code, basis: 'jedec' },
        'derived',
        [hitEvidence(source.file, hit)],
        `JEDEC 제조사 ID ${code}${id ? ` → ${VENDORS[id].name}` : ' (매핑 없음)'}`,
      ),
    );
  }

  // 용량: dram-size → sysctl hw.memsize
  const sizeCandidates: Field<number>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.dramSize))) {
    const num = ioToNumber(parseIOValue(hit.raw));
    if (!num || num <= 0) continue;
    const { bytes, assumed } = normalizeDramSize(num);
    sizeCandidates.push(
      makeField(bytes, assumed === 'bytes' ? 'confirmed' : 'derived', [hitEvidence(source.file, hit)], assumed === 'bytes' ? undefined : `값 ${num} 을 ${assumed} 단위로 해석`),
    );
  }
  const memsize = sysctl?.values['hw.memsize'];
  if (memsize && /^\d+$/.test(memsize.value)) {
    sizeCandidates.push(makeField(Number(memsize.value), 'derived', [memsize.evidence], 'hw.memsize 는 OS 가 쓰는 메모리 기준이라 실제보다 약간 작습니다.'));
  }

  const typeCandidates: Field<string>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.dramType))) {
    const text = ioToIdentifier(parseIOValue(hit.raw));
    if (text) typeCandidates.push(makeField(text, 'confirmed', [hitEvidence(source.file, hit)]));
  }

  return {
    vendor: chooseField(vendorCandidates),
    sizeBytes: chooseField(sizeCandidates),
    type: chooseField(typeCandidates),
  };
}
