import { CAMERA_MODULE_PREFIXES } from '../../../data/partMappings';
import { CAMERA_SERIAL_KEY } from '../ioreg/keys';
import { ioToIdentifier, parseIOValue } from '../ioreg/valueParser';
import type { CameraModule, CameraRole } from '../../common/types';
import { hitEvidence, hitsOf, makeField, prefixVendorField, type IoregSource } from './common';

export const CAMERA_ROLE_LABEL: Record<CameraRole, string> = {
  'back-wide': '후면 광각',
  'back-ultrawide': '후면 초광각',
  'back-tele': '후면 망원',
  back: '후면',
  front: '전면',
  'front-ir': '전면 적외선 (Face ID)',
  other: '카메라 모듈',
};

export const ROLE_ORDER: CameraRole[] = ['back-wide', 'back-ultrawide', 'back-tele', 'back', 'front', 'front-ir', 'other'];

/** 키 이름의 토큰으로 카메라 위치를 판별한다. 예: BackTeleCameraModuleSerialNumString → 후면 망원 */
export function cameraRoleFromKey(key: string): CameraRole {
  const k = key.toLowerCase();
  const front = k.includes('front');
  const back = k.includes('back') || k.includes('rear');
  if (front) return /frontir|infrared|truedepth|pearl/.test(k) ? 'front-ir' : 'front';
  if (back) {
    if (k.includes('tele')) return 'back-tele';
    if (/superwide|ultrawide|ultra/.test(k)) return 'back-ultrawide';
    return 'back-wide';
  }
  return 'other';
}

export function extractCameras(ioreg: IoregSource[]): CameraModule[] {
  const byRole = new Map<string, CameraModule>();
  for (const { source, hit } of hitsOf(ioreg, (h) => CAMERA_SERIAL_KEY.test(h.key))) {
    const serialText = ioToIdentifier(parseIOValue(hit.raw));
    if (!serialText || serialText.length < 4) continue;
    const role = cameraRoleFromKey(hit.key);
    const dedupeKey = `${role}:${serialText}`;
    const existing = byRole.get(dedupeKey);
    const evidence = hitEvidence(source.file, hit);
    if (existing) {
      // 같은 시리얼이 문자열/숫자 키로 두 번 나오면 근거만 합친다.
      if (existing.serial && existing.serial.evidence.length < 4) existing.serial.evidence.push(evidence);
      continue;
    }
    const serial = makeField(serialText, 'confirmed', [evidence]);
    byRole.set(dedupeKey, {
      role,
      roleLabel: CAMERA_ROLE_LABEL[role],
      key: hit.key,
      serial,
      vendor: prefixVendorField(CAMERA_MODULE_PREFIXES, serial, 3, '카메라 모듈 시리얼'),
    });
  }
  return [...byRole.values()].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
}
