/**
 * AP(SoC) 코드 → 제품명. Galaxy 의 ro.soc.model / ro.board.platform 값으로 찾는다.
 * 코드 자체는 로그 원문(확인됨), 제품명은 이 표로 바꾼 값(계산값)으로 표시한다.
 */
import type { VendorId } from './vendors';

export interface SocModel {
  vendorId: VendorId;
  name: string;
  note?: string;
  /** 제조 공정 (제조사 발표·보도 기준) */
  process?: string;
  /** CPU 코어 구성 (제조사 사양 기준) */
  cores?: { total: number; layout: string };
  /** AP 에 통합된 모뎀 (사양 기준) */
  modem?: string;
}

export const SOC_MODELS: Record<string, SocModel> = {
  SM8450: { vendorId: 'qualcomm', name: 'Snapdragon 8 Gen 1', process: 'Samsung 4nm', cores: { total: 8, layout: '1 + 3 + 4' }, modem: 'Snapdragon X65' },
  SM8475: { vendorId: 'qualcomm', name: 'Snapdragon 8+ Gen 1', process: 'TSMC N4', cores: { total: 8, layout: '1 + 3 + 4' }, modem: 'Snapdragon X65' },
  SM8550: { vendorId: 'qualcomm', name: 'Snapdragon 8 Gen 2', process: 'TSMC N4', cores: { total: 8, layout: '1 + 4 + 3' }, modem: 'Snapdragon X70' },
  SM8650: { vendorId: 'qualcomm', name: 'Snapdragon 8 Gen 3', process: 'TSMC N4P', cores: { total: 8, layout: '1 + 5 + 2' }, modem: 'Snapdragon X75' },
  SM8635: { vendorId: 'qualcomm', name: 'Snapdragon 8s Gen 3', process: 'TSMC N4P', cores: { total: 8, layout: '1 + 4 + 3' } },
  SM8750: { vendorId: 'qualcomm', name: 'Snapdragon 8 Elite', process: 'TSMC N3E', cores: { total: 8, layout: '2 + 6' }, modem: 'Snapdragon X80' },
  SM8850: { vendorId: 'qualcomm', name: 'Snapdragon 8 Elite Gen 5', process: 'TSMC N3P', cores: { total: 8, layout: '2 + 6' }, modem: 'Snapdragon X85' },
  S5E9925: { vendorId: 'exynos', name: 'Exynos 2200', process: 'Samsung 4nm', cores: { total: 8, layout: '1 + 3 + 4' } },
  S5E9945: { vendorId: 'exynos', name: 'Exynos 2400', process: 'Samsung 4nm', cores: { total: 10, layout: '1 + 2 + 3 + 4' } },
  S5E9955: { vendorId: 'exynos', name: 'Exynos 2500', process: 'Samsung 3nm (SF3)', cores: { total: 10, layout: '1 + 2 + 5 + 2' } },
  S5E9965: { vendorId: 'exynos', name: 'Exynos 2600', note: '출시 전 보도 기준 코드', process: 'Samsung 2nm (SF2)', cores: { total: 10, layout: '1 + 3 + 6' } },
  S5E8835: { vendorId: 'exynos', name: 'Exynos 1380', process: 'Samsung 5nm', cores: { total: 8, layout: '4 + 4' } },
  S5E8845: { vendorId: 'exynos', name: 'Exynos 1580', process: 'Samsung 4nm', cores: { total: 8, layout: '1 + 3 + 4' } },
  MT6985: { vendorId: 'mediatek', name: 'Dimensity 9200', process: 'TSMC N4', cores: { total: 8, layout: '1 + 3 + 4' } },
  MT6989: { vendorId: 'mediatek', name: 'Dimensity 9300', process: 'TSMC N4P', cores: { total: 8, layout: '4 + 4' } },
  MT6991: { vendorId: 'mediatek', name: 'Dimensity 9400', process: 'TSMC N3E', cores: { total: 8, layout: '1 + 3 + 4' } },
};

/** Qualcomm 플랫폼 코드명 → 칩 코드 (ro.board.platform 만 있을 때 추정용) */
export const QUALCOMM_PLATFORMS: Record<string, string> = {
  taro: 'SM8450',
  kalama: 'SM8550',
  pineapple: 'SM8650',
  sun: 'SM8750',
};

/** 'QTI' · 'Samsung' · 'Mediatek' 같은 ro.soc.manufacturer 값 → 제조사 */
export function socVendorFrom(manufacturer: string | undefined, code: string | undefined): VendorId | null {
  const text = `${manufacturer ?? ''} ${code ?? ''}`;
  if (/qti|qualcomm|qcom|\bsm\d{4}/i.test(text)) return 'qualcomm';
  if (/exynos|s5e\d{4}|samsung|\bslsi\b/i.test(text)) return 'exynos';
  if (/mediatek|\bmt\d{4}/i.test(text)) return 'mediatek';
  return null;
}

/** 'SM8750', 's5e9945', 'exynos2400', 'mt6989' → 표 키 (없으면 null) */
export function socKey(code: string): string | null {
  const c = code.trim().toUpperCase();
  if (/^SM\d{4}/.test(c)) return c.slice(0, 6);
  if (/^S5E\d{4}$/.test(c)) return c;
  if (/^MT\d{4}/.test(c)) return c.slice(0, 6);
  const exynos = /^EXYNOS(\d{4})$/.exec(c);
  if (exynos) return Object.keys(SOC_MODELS).find((k) => SOC_MODELS[k].name === `Exynos ${exynos[1]}`) ?? null;
  return null;
}
