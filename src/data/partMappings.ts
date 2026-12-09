/**
 * 부품 시리얼 접두 코드 → 제조사 매핑 테이블.
 *
 * Apple 은 이 코드표를 공개하지 않는다. 아래 값은 요청 명세와 수리 커뮤니티 보고를 모은 것이므로
 * 화면에는 항상 "추정" 으로 표시한다. 실제 기기 로그로 확인되면 confidence 를 올리거나 항목을 추가한다.
 */
import type { VendorId } from './vendors';

export interface PrefixRule {
  prefix: string;
  vendorId: VendorId;
  /** 카드에 표시할 이름 (예: "Samsung Display") */
  label: string;
  /** spec: 요청 명세 제공 / community: 수리 커뮤니티 보고 */
  source: 'spec' | 'community';
  note?: string;
}

/** 디스플레이: raw-panel-serial-number 앞 3자리 */
export const DISPLAY_PANEL_PREFIXES: PrefixRule[] = [
  { prefix: 'G9N', vendorId: 'samsung', label: 'Samsung Display', source: 'spec' },
  { prefix: 'G9Q', vendorId: 'samsung', label: 'Samsung Display', source: 'spec' },
  { prefix: 'G9P', vendorId: 'samsung', label: 'Samsung Display', source: 'spec' },
  { prefix: 'G9L', vendorId: 'samsung', label: 'Samsung Display', source: 'spec' },
  { prefix: 'GVC', vendorId: 'lg-display', label: 'LG Display', source: 'spec' },
  { prefix: 'GH3', vendorId: 'lg-display', label: 'LG Display', source: 'spec' },
  { prefix: 'GH5', vendorId: 'lg-display', label: 'LG Display', source: 'spec' },
  { prefix: 'GVE', vendorId: 'lg-display', label: 'LG Display', source: 'spec' },
  { prefix: 'J5V', vendorId: 'boe', label: 'BOE', source: 'spec' },
  { prefix: 'B02', vendorId: 'boe', label: 'BOE', source: 'spec' },
  { prefix: 'B03', vendorId: 'boe', label: 'BOE', source: 'spec' },
];

/**
 * 배터리: 배터리 시리얼 앞 3자리 (팩 조립사 기준. 셀 제조사 ATL·LG 등과는 다를 수 있음)
 * 출처: Baidu Jingyan / Zhihu 수리 가이드, Apple Community 의 3uTools 표시 사례(FG9 → SIMPLO).
 */
export const BATTERY_SERIAL_PREFIXES: PrefixRule[] = [
  { prefix: 'F5D', vendorId: 'desay', label: 'Desay', source: 'community' },
  { prefix: 'F8Y', vendorId: 'sunwoda', label: 'Sunwoda', source: 'community' },
  { prefix: 'FG9', vendorId: 'simplo', label: 'Simplo', source: 'community' },
];

/**
 * 배터리 노드의 Manufacturer 코드 (macOS AppleSmartBattery 에서 쓰이는 약어, 구형 iOS 에도 존재).
 * 코드 → [제조사 ID | null, 표시 이름]
 */
export const BATTERY_MANUFACTURER_CODES: Record<string, [VendorId | null, string]> = {
  SMP: ['simplo', 'Simplo'],
  DSY: ['desay', 'Desay'],
  SWD: ['sunwoda', 'Sunwoda'],
  ATL: ['atl', 'ATL'],
  DP: [null, 'Dynapack'],
  LGC: [null, 'LG Chem'],
};

/**
 * 카메라: 카메라 모듈 시리얼 앞자리 (모듈 조립사 기준 — 이미지 센서 제조사와 다를 수 있음).
 * 2026-12 기준 공개된 코드표를 찾지 못해 비워 둔다. 실제 로그로 확인되면 여기에 추가한다.
 * 예) { prefix: 'XXX', vendorId: 'lg-innotek', label: 'LG Innotek', source: 'community' }
 */
export const CAMERA_MODULE_PREFIXES: PrefixRule[] = [];

/** JEDEC LPDDR 제조사 ID (Mode Register 5) */
export const DRAM_JEDEC_IDS: Record<number, VendorId> = {
  0x01: 'samsung',
  0x03: 'micron', // Elpida (Micron 인수)
  0x06: 'sk-hynix',
  0xff: 'micron',
};

/** 가장 긴 접두사가 일치하는 규칙을 찾는다 (대소문자 무시). */
export function matchPrefix(rules: PrefixRule[], serial: string | null | undefined): PrefixRule | null {
  if (!serial) return null;
  const upper = serial.trim().toUpperCase();
  let best: PrefixRule | null = null;
  for (const rule of rules) {
    if (upper.startsWith(rule.prefix.toUpperCase()) && (!best || rule.prefix.length > best.prefix.length)) best = rule;
  }
  return best;
}

export const PREFIX_SOURCE_LABEL: Record<PrefixRule['source'], string> = {
  spec: '요청 명세 코드표',
  community: '수리 커뮤니티 보고',
};
