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
  /** spec: 요청 명세 제공 / community: 수리 커뮤니티 보고 / naming: 부품 번호 명명 규칙 */
  source: 'spec' | 'community' | 'naming';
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
 * 카메라: 카메라 모듈 시리얼 앞 3자리 → 모듈 조립사 (이미지 센서 제조사와는 다르다).
 * 값은 요청 명세(v3)가 준 접두어이며 Apple 공개 자료로 검증할 수 없어 항상 "추정" 으로 표시한다.
 * Sharp 는 명세에 접두어가 없어 로고만 준비해 두었다. 확인된 접두어가 생기면 여기에 한 줄 추가한다.
 */
export const CAMERA_MODULE_PREFIXES: PrefixRule[] = [
  { prefix: 'DN8', vendorId: 'lg-innotek', label: 'LG Innotek', source: 'spec' },
  { prefix: 'GCF', vendorId: 'lg-innotek', label: 'LG Innotek', source: 'spec' },
  { prefix: 'DNM', vendorId: 'cowell', label: 'Cowell', source: 'spec' },
  { prefix: 'FOW', vendorId: 'foxconn', label: 'Foxconn', source: 'spec' },
];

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
  naming: '부품 번호 명명 규칙',
};

/* ---------------- Galaxy ---------------- */

/**
 * Galaxy 패널 이름(lcd_type 등) 앞부분 → 패널 제조사.
 * 삼성 커널은 패널 종류를 'SDC_…', 'BOE_…' 처럼 제조사 약어로 시작하는 이름으로 노출한다.
 * AMS/AMB/AMF 는 Samsung Display 의 AMOLED 제품 번호 체계. 모두 명명 규칙 기반 추정이다.
 */
export const GALAXY_PANEL_PREFIXES: PrefixRule[] = [
  { prefix: 'SDC', vendorId: 'samsung', label: 'Samsung Display', source: 'naming' },
  { prefix: 'AMS', vendorId: 'samsung', label: 'Samsung Display', source: 'naming' },
  { prefix: 'AMB', vendorId: 'samsung', label: 'Samsung Display', source: 'naming' },
  { prefix: 'AMF', vendorId: 'samsung', label: 'Samsung Display', source: 'naming' },
  { prefix: 'BOE', vendorId: 'boe', label: 'BOE', source: 'naming' },
  { prefix: 'LGD', vendorId: 'lg-display', label: 'LG Display', source: 'naming' },
];

/** 로고는 없지만 이름은 알 수 있는 패널 제조사 약어 */
export const PANEL_VENDOR_NAMES: Record<string, string> = {
  CSOT: 'TCL CSOT',
  CSO: 'TCL CSOT',
  TMA: 'Tianma',
  TIANMA: 'Tianma',
  VXN: 'Visionox',
  AUO: 'AU Optronics',
};

/**
 * EDID PNP 제조사 코드 (dumpsys SurfaceFlinger 의 pnpId).
 * 휴대폰 내장 패널은 HWC(디스플레이 드라이버)가 EDID 를 만들어 붙이는 경우가 많아,
 * QCM(퀄컴)·GGL(구글)처럼 패널 제조사가 아닌 값이 나올 수 있다 → PNP_NOT_PANEL.
 */
export const PNP_PANEL_VENDORS: Record<string, [VendorId | null, string]> = {
  SDC: ['samsung', 'Samsung Display'],
  BOE: ['boe', 'BOE'],
  LGD: ['lg-display', 'LG Display'],
  SHP: ['sharp', 'Sharp'],
  CSO: [null, 'TCL CSOT'],
  TMA: [null, 'Tianma'],
  AUO: [null, 'AU Optronics'],
};

export const PNP_NOT_PANEL: Record<string, string> = {
  QCM: 'Qualcomm 디스플레이 드라이버 기본값',
  GGL: 'Google 디스플레이 드라이버 기본값',
  MTK: 'MediaTek 디스플레이 드라이버 기본값',
};

/** UFS 모델 번호 앞부분 → 제조사 (SCSI vendor 필드가 비어 있을 때만 쓴다) */
export const UFS_MODEL_PREFIXES: PrefixRule[] = [
  { prefix: 'KLU', vendorId: 'samsung', label: 'Samsung', source: 'naming' },
  { prefix: 'HN8', vendorId: 'sk-hynix', label: 'SK hynix', source: 'naming' },
  { prefix: 'H9', vendorId: 'sk-hynix', label: 'SK hynix', source: 'naming' },
  { prefix: 'THG', vendorId: 'kioxia', label: 'Kioxia', source: 'naming' },
  { prefix: 'MT', vendorId: 'micron', label: 'Micron', source: 'naming' },
  { prefix: 'SDIN', vendorId: 'sandisk-wd', label: 'SanDisk (WD)', source: 'naming' },
];

/** 이미지 센서 이름 앞부분 → 센서 제조사 (모듈 조립사와는 다를 수 있음) */
export const CAMERA_SENSOR_PREFIXES: PrefixRule[] = [
  { prefix: 'S5K', vendorId: 'samsung', label: 'Samsung ISOCELL', source: 'naming' },
  { prefix: 'IMX', vendorId: 'sony', label: 'Sony', source: 'naming' },
  { prefix: 'OV', vendorId: 'omnivision', label: 'OmniVision', source: 'naming' },
  { prefix: 'HI', vendorId: 'sk-hynix', label: 'SK hynix', source: 'naming' },
];

/** 로고 없는 센서 제조사 */
export const CAMERA_SENSOR_NAMES: Record<string, string> = {
  GC: 'GalaxyCore',
};
