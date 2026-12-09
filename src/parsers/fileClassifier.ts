import type { SourceKind } from './types';

/** 경로의 마지막 구성요소. tar 는 '/', Windows 드래그 경로는 '\' 를 쓸 수 있다. */
export function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? path;
}

/**
 * 파일명 패턴으로 분석 대상을 판별한다. iOS 버전마다 하위 폴더가 달라
 * 고정 경로 대신 파일 이름만 본다.
 */
export function classifyPath(path: string): SourceKind | null {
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
  return null;
}

export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  ioDeviceTree: 'IODeviceTree (ioreg)',
  ioService: 'IOService (ioreg)',
  analytics: 'Analytics 로그',
  batteryHealth: 'BatteryHealth 로그',
  batteryPlist: 'Battery plist',
  sysctl: 'sysctl',
  disks: 'disks',
};
