import { baseName } from '../common/paths';
import type { IphoneSourceKind } from '../common/types';

export { baseName };

/**
 * 파일명 패턴으로 분석 대상을 판별한다. iOS 버전마다 하위 폴더가 달라
 * 고정 경로 대신 파일 이름만 본다.
 */
export function classifyPath(path: string): IphoneSourceKind | null {
  const name = baseName(path);
  if (!name || name.startsWith('._')) return null; // macOS AppleDouble 메타 파일
  const lower = name.toLowerCase();

  if (lower === 'iodevicetree.txt') return 'ioDeviceTree';
  if (lower === 'ioservice.txt') return 'ioService';
  if (/^analytics-.+\.(ips\.ca\.synced|ips|ca\.synced|json)$/i.test(name)) return 'analytics';
  if (/^batteryhealth.*\.(log|txt)$/i.test(name)) return 'batteryHealth';
  if (/\.plist$/i.test(name) && /battery(ui|health)/i.test(name)) return 'batteryPlist';
  if (/^sysctl(-a)?\.txt$/i.test(name)) return 'sysctl';
  if (lower === 'disks.txt') return 'disks';
  if (/^panic-full-.+\.ips$/i.test(name)) return 'panic';
  return null;
}

export { SOURCE_KIND_LABEL } from '../common/sources';
