/**
 * 판매 지역 코드표.
 * - Apple region-info (모델 번호 뒤 'KH/A' 부분) — Apple 지원 문서·리셀러 표기 기준
 * - Samsung CSC 판매 코드 (ro.csc.sales_code) — 펌웨어 배포 표기 기준
 * 표에 없는 코드는 원문만 보여 준다.
 */
export const APPLE_REGIONS: Record<string, string> = {
  'KH/A': '한국',
  'LL/A': '미국',
  'J/A': '일본',
  'CH/A': '중국 본토',
  'ZP/A': '홍콩 · 마카오',
  'ZA/A': '싱가포르',
  'TA/A': '대만',
  'X/A': '호주',
  'C/A': '캐나다',
  'B/A': '영국 · 아일랜드',
  'HN/A': '인도',
};

export const SAMSUNG_CSC: Record<string, string> = {
  KOO: '한국 자급제',
  SKC: '한국 SK텔레콤',
  KTC: '한국 KT',
  LUC: '한국 LG U+',
  XAA: '미국 언락',
  ATT: '미국 AT&T',
  TMB: '미국 T-Mobile',
  VZW: '미국 Verizon',
  XAC: '캐나다',
  BTU: '영국',
  DBT: '독일',
  XEF: '프랑스',
  EUX: '유럽 통합',
  INS: '인도',
  XSA: '호주',
  XSP: '싱가포르',
  TGY: '홍콩',
  BRI: '대만',
  CHC: '중국',
  ZTO: '브라질',
  DCM: '일본 NTT docomo',
  KDI: '일본 au',
};

export function appleRegionLabel(code: string): string | null {
  return APPLE_REGIONS[code.toUpperCase()] ?? null;
}

export function samsungCscLabel(code: string): string | null {
  return SAMSUNG_CSC[code.toUpperCase()] ?? null;
}
