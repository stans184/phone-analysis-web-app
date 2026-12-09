import type { SourceKind } from './types';

export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  ioDeviceTree: 'IODeviceTree (ioreg)',
  ioService: 'IOService (ioreg)',
  analytics: 'Analytics 로그',
  batteryHealth: 'BatteryHealth 로그',
  batteryPlist: 'Battery plist',
  sysctl: 'sysctl',
  disks: 'disks',
  panic: '패닉 로그 (panic-full)',
  bugreport: 'bugreport 본문',
  dumpstateBoard: 'dumpstate_board',
};
