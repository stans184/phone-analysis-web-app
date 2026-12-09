/** 제조사 식별자와 표시 이름. 로고(VendorLogo)와 매핑 테이블이 이 ID 를 공유한다. */

export type VendorId =
  | 'apple'
  | 'samsung'
  | 'lg-display'
  | 'lg-innotek'
  | 'boe'
  | 'sk-hynix'
  | 'micron'
  | 'kioxia'
  | 'sandisk-wd'
  | 'sony'
  | 'sharp'
  | 'desay'
  | 'sunwoda'
  | 'simplo'
  | 'atl'
  | 'qualcomm'
  | 'exynos'
  | 'mediatek'
  | 'omnivision'
  | 'broadcom'
  | 'cowell'
  | 'foxconn'
  | 'nxp'
  | 'cirrus'
  | 'tsmc';

export interface VendorInfo {
  id: VendorId;
  name: string;
  nameKo?: string;
  /** 로그에 적힌 제조사 문자열을 ID 로 바꿀 때 쓰는 패턴 */
  pattern: RegExp;
}

export const VENDORS: Record<VendorId, VendorInfo> = {
  apple: { id: 'apple', name: 'Apple', nameKo: '애플', pattern: /^apple\b/i },
  samsung: { id: 'samsung', name: 'Samsung', nameKo: '삼성', pattern: /samsung|\bsec\b|\bsdc\b/i },
  'lg-display': { id: 'lg-display', name: 'LG Display', nameKo: 'LG디스플레이', pattern: /lg\s*display|\blgd\b/i },
  'lg-innotek': { id: 'lg-innotek', name: 'LG Innotek', nameKo: 'LG이노텍', pattern: /lg\s*innotek/i },
  boe: { id: 'boe', name: 'BOE', pattern: /\bboe\b/i },
  'sk-hynix': { id: 'sk-hynix', name: 'SK hynix', nameKo: 'SK하이닉스', pattern: /hynix/i },
  micron: { id: 'micron', name: 'Micron', nameKo: '마이크론', pattern: /micron|elpida/i },
  kioxia: { id: 'kioxia', name: 'Kioxia', nameKo: '키옥시아', pattern: /kioxia|toshiba/i },
  'sandisk-wd': { id: 'sandisk-wd', name: 'SanDisk (WD)', nameKo: '샌디스크', pattern: /sandisk|western\s*digital|\bwdc?\b/i },
  sony: { id: 'sony', name: 'Sony', nameKo: '소니', pattern: /\bsony\b/i },
  sharp: { id: 'sharp', name: 'Sharp', nameKo: '샤프', pattern: /\bsharp\b/i },
  desay: { id: 'desay', name: 'Desay', pattern: /desay/i },
  sunwoda: { id: 'sunwoda', name: 'Sunwoda', pattern: /sunwoda/i },
  simplo: { id: 'simplo', name: 'Simplo', pattern: /simplo/i },
  atl: { id: 'atl', name: 'ATL', pattern: /\batl\b|amperex/i },
  qualcomm: { id: 'qualcomm', name: 'Qualcomm Snapdragon', nameKo: '퀄컴', pattern: /qualcomm|snapdragon|\bqti\b|\bqcom\b/i },
  exynos: { id: 'exynos', name: 'Samsung Exynos', nameKo: '엑시노스', pattern: /exynos/i },
  mediatek: { id: 'mediatek', name: 'MediaTek', nameKo: '미디어텍', pattern: /mediatek|dimensity/i },
  omnivision: { id: 'omnivision', name: 'OmniVision', nameKo: '옴니비전', pattern: /omnivision/i },
  broadcom: { id: 'broadcom', name: 'Broadcom', nameKo: '브로드컴', pattern: /broadcom|\bbcm\d|bcmdhd/i },
  cowell: { id: 'cowell', name: 'Cowell', nameKo: '코웰', pattern: /\bcowell\b/i },
  foxconn: { id: 'foxconn', name: 'Foxconn', nameKo: '폭스콘', pattern: /foxconn|hon\s*hai/i },
  nxp: { id: 'nxp', name: 'NXP', pattern: /\bnxp\b/i },
  cirrus: { id: 'cirrus', name: 'Cirrus Logic', nameKo: '시러스 로직', pattern: /cirrus/i },
  tsmc: { id: 'tsmc', name: 'TSMC', pattern: /\btsmc\b/i },
};

export const VENDOR_IDS = Object.keys(VENDORS) as VendorId[];

/** "SK Hynix", "TOSHIBA" 같은 로그 문자열을 제조사 ID 로 변환한다. */
export function vendorFromName(text: string | null | undefined): VendorId | null {
  if (!text) return null;
  for (const id of VENDOR_IDS) {
    if (VENDORS[id].pattern.test(text)) return id;
  }
  return null;
}
