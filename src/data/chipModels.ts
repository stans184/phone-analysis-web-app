/**
 * iPhone AP · 통신 칩 표.
 *
 * - APPLE_CHIPS: IODeviceTree 의 칩 코드(compatible "arm-io,t8140", platform-name 등) → 칩 이름·공정·코어.
 * - IPHONE_RADIOS: 모델 식별자 → 모뎀 · Wi-Fi/BT 칩 (Apple 발표·분해 보도 기준).
 *   로그에서 칩을 찾지 못했을 때만 "사양 기준" 으로 표시하는 보조 자료다.
 */
import type { VendorId } from './vendors';

export interface AppleChip {
  name: string;
  /** 같은 칩 코드를 쓰는 Pro 등급 이름 */
  proName?: string;
  process: string;
  cores?: { total: number; layout: string };
  note?: string;
}

const SIX_CORE = { total: 6, layout: '2P + 4E' };

export const APPLE_CHIPS: Record<string, AppleChip> = {
  t8101: { name: 'A14 Bionic', process: 'TSMC N5', cores: SIX_CORE },
  t8110: { name: 'A15 Bionic', process: 'TSMC N5P', cores: SIX_CORE },
  t8120: { name: 'A16 Bionic', process: 'TSMC N4', cores: SIX_CORE },
  t8130: { name: 'A17 Pro', process: 'TSMC N3B', cores: SIX_CORE },
  t8140: { name: 'A18', proName: 'A18 Pro', process: 'TSMC N3E', cores: SIX_CORE },
  t8150: { name: 'A19', proName: 'A19 Pro', process: 'TSMC N3P', cores: SIX_CORE },
  t8160: { name: 'A20', proName: 'A20 Pro', process: 'TSMC N2', note: '출시 전 보도 기준' },
};

/** Pro 등급 칩을 쓰는 모델 (같은 칩 코드라도 이름이 갈린다) */
const PRO_CHIP_MODELS = new Set([
  'iPhone16,1', 'iPhone16,2',
  'iPhone17,1', 'iPhone17,2',
  'iPhone18,1', 'iPhone18,2', 'iPhone18,4',
  'iPhone19,2', 'iPhone19,3', 'iPhone19,7', 'iPhone19,4',
]);

/** 'arm-io,t8140' · 't8140' · 'T8140' → 't8140' (표에 없으면 null) */
export function appleChipKey(text: string): string | null {
  const m = /\bt(8\d{3})\b/i.exec(text);
  return m && APPLE_CHIPS[`t${m[1]}`] ? `t${m[1]}` : null;
}

export function appleChipName(key: string, identifier: string | undefined): string {
  const chip = APPLE_CHIPS[key];
  return identifier && chip.proName && PRO_CHIP_MODELS.has(identifier) ? chip.proName : chip.name;
}

export interface RadioSpec {
  vendorId: VendorId | null;
  name: string;
}

export interface IphoneRadios {
  modem?: RadioSpec;
  wireless?: RadioSpec;
  source: string;
}

const QUALCOMM = (model: string): RadioSpec => ({ vendorId: 'qualcomm', name: `Qualcomm ${model}` });
const BROADCOM: RadioSpec = { vendorId: 'broadcom', name: 'Broadcom' };
const APPLE_N1: RadioSpec = { vendorId: 'apple', name: 'Apple N1' };
const TEARDOWN = '분해 보도 기준';
const APPLE_SPEC = 'Apple 발표 · 분해 보도 기준';

export const IPHONE_RADIOS: Record<string, IphoneRadios> = {
  'iPhone15,4': { modem: QUALCOMM('Snapdragon X70'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone15,5': { modem: QUALCOMM('Snapdragon X70'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone16,1': { modem: QUALCOMM('Snapdragon X70'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone16,2': { modem: QUALCOMM('Snapdragon X70'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone17,1': { modem: QUALCOMM('Snapdragon X71'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone17,2': { modem: QUALCOMM('Snapdragon X71'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone17,3': { modem: QUALCOMM('Snapdragon X71'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone17,4': { modem: QUALCOMM('Snapdragon X71'), wireless: BROADCOM, source: TEARDOWN },
  'iPhone17,5': { modem: { vendorId: 'apple', name: 'Apple C1' }, wireless: BROADCOM, source: APPLE_SPEC },
  'iPhone18,1': { modem: QUALCOMM('Snapdragon 모뎀'), wireless: APPLE_N1, source: APPLE_SPEC },
  'iPhone18,2': { modem: QUALCOMM('Snapdragon 모뎀'), wireless: APPLE_N1, source: APPLE_SPEC },
  'iPhone18,3': { modem: QUALCOMM('Snapdragon 모뎀'), wireless: APPLE_N1, source: APPLE_SPEC },
  'iPhone18,4': { modem: { vendorId: 'apple', name: 'Apple C1X' }, wireless: APPLE_N1, source: APPLE_SPEC },
};
