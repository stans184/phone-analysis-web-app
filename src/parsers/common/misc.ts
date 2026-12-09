import type { MiscKey, VendorMatch } from './types';

/** 기타 하드웨어 표시 순서와 이름 */
export const MISC_ORDER: MiscKey[] = ['uwb', 'nfc', 'biometric', 'haptics', 'audio', 'usb'];

export const MISC_LABEL: Record<MiscKey, string> = {
  uwb: 'UWB',
  nfc: 'NFC',
  biometric: '생체 인증',
  haptics: '햅틱',
  audio: '오디오 앰프',
  usb: 'USB-C',
};

/** 패닉 원인 한 줄: 제어 문자 제거 · 긴 주소 생략 · 길이 제한 */
export function cleanPanicReason(text: string, max = 140): string {
  let t = '';
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    t += c < 32 || c === 127 ? ' ' : ch;
  }
  t = t.replace(/0x[0-9a-fA-F]{8,}/g, '0x…').replace(/\s{2,}/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

/** 기타 부품 칩 이름 → 제조사 (부품 번호 명명 규칙). 모르는 칩이면 null */
const MISC_CHIPS: { test: RegExp; match: Omit<VendorMatch, 'code'> }[] = [
  { test: /^cs(35|40|42|47)l\d{2}/i, match: { vendorId: 'cirrus', label: 'Cirrus Logic', basis: 'part', source: 'CS35Lxx·CS40Lxx 는 Cirrus Logic 앰프·햅틱 드라이버 칩 번호' } },
  { test: /^(sn1[0-2]0|sn2[0-2]0|pn5\d{2}|nxp)/i, match: { vendorId: 'nxp', label: 'NXP', basis: 'part', source: 'SN1x0·SN2x0·PN5xx 는 NXP NFC 컨트롤러 칩 번호' } },
  { test: /^(sec[-_]?nfc|s3n[a-z]{2}\d)/i, match: { vendorId: 'samsung', label: 'Samsung', basis: 'part', source: 'sec-nfc · S3NRN 은 Samsung System LSI NFC 컨트롤러' } },
  { test: /^(st21nfc|st54)/i, match: { vendorId: null, label: 'STMicroelectronics', basis: 'part', source: 'ST21NFC·ST54 는 STMicroelectronics NFC 칩 번호' } },
  { test: /^tas25\d{2}/i, match: { vendorId: null, label: 'Texas Instruments', basis: 'part', source: 'TAS25xx 는 Texas Instruments 앰프 칩 번호' } },
  { test: /^aw88\d{3}/i, match: { vendorId: null, label: 'Awinic', basis: 'part', source: 'AW88xxx 는 Awinic 앰프 칩 번호' } },
];

export function miscChipVendor(chip: string): VendorMatch | null {
  const hit = MISC_CHIPS.find((c) => c.test.test(chip));
  return hit ? { ...hit.match, code: chip.toUpperCase() } : null;
}
