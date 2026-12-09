import { describe, expect, it } from 'vitest';
import { classifyPath } from './fileClassifier';

describe('classifyPath', () => {
  it.each([
    ['sysdiagnose_x/ioreg/IODeviceTree.txt', 'ioDeviceTree'],
    ['IOService.txt', 'ioService'],
    ['a/b/c/iodevicetree.TXT', 'ioDeviceTree'],
    ['crashes_and_spins/Analytics-2026-12-01-090012.ips.ca.synced', 'analytics'],
    ['Analytics-2026-12-01-090012.ips', 'analytics'],
    ['Analytics-Journal-2026-12-01.json', 'analytics'],
    ['logs/BatteryHealth/BatteryHealth.log', 'batteryHealth'],
    ['logs/BatteryUI/BatteryUI.plist', 'batteryPlist'],
    ['com.apple.batteryhealth.plist', 'batteryPlist'],
    ['sysctl.txt', 'sysctl'],
    ['disks.txt', 'disks'],
    ['C:\\Users\\me\\sysdiagnose\\ioreg\\IOService.txt', 'ioService'],
  ])('%s → %s', (path, kind) => {
    expect(classifyPath(path)).toBe(kind);
  });

  it.each([
    'sysdiagnose_x/ioreg/IOPower.txt',
    'system_logs.logarchive/00/big.tracev3',
    'ioreg/._IOService.txt',
    'summaries/crashes_and_spins.log',
    'other.plist',
  ])('%s 는 대상이 아니다', (path) => {
    expect(classifyPath(path)).toBeNull();
  });
});
