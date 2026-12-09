import { describe, expect, it } from 'vitest';
import { matchPrefix, BATTERY_SERIAL_PREFIXES, DISPLAY_PANEL_PREFIXES } from '../../data/partMappings';
import { marketingNameFor } from '../../data/deviceModels';
import { vendorFromName } from '../../data/vendors';
import { isInterestingIoregKey } from './ioreg/keys';
import { scanIoregText } from './ioreg/scanner';
import { buildReport, type AnalysisInput } from './report';
import type { SourceFileInfo } from '../common/types';
import { memoryTierGB, storageTierGB } from '../common/units';

function input(service: string, deviceTree = ''): AnalysisInput {
  const sources: SourceFileInfo[] = [
    { path: 'IOService.txt', kind: 'ioService', size: service.length, lines: 0, hits: 0, status: 'parsed' },
  ];
  if (deviceTree) sources.push({ path: 'IODeviceTree.txt', kind: 'ioDeviceTree', size: 1, lines: 0, hits: 0, status: 'parsed' });
  return {
    inputLabel: 't',
    sources,
    ioreg: [
      { file: 'IOService.txt', kind: 'ioService', hits: scanIoregText(service, isInterestingIoregKey).hits },
      ...(deviceTree ? [{ file: 'IODeviceTree.txt', kind: 'ioDeviceTree' as const, hits: scanIoregText(deviceTree, isInterestingIoregKey).hits }] : []),
    ],
    analytics: [],
    batteryLogs: [],
    plists: [],
    sysctl: null,
    disks: null,
    now: new Date('2026-12-09T00:00:00Z'),
  };
}

const battery = (props: string) =>
  `+-o Root  <class IORegistryEntry, id 1>\n  +-o AppleSmartBattery  <class AppleSmartBattery, id 2>\n      {\n${props}\n      }\n`;

describe('buildReport', () => {
  it('매핑에 없는 패널 코드는 미확인으로 원문 코드를 남긴다', () => {
    const r = buildReport(input('', '+-o Root  <class IORegistryEntry, id 1>\n  | {\n  |   "raw-panel-serial-number" = <"ZZZ12345">\n  | }'));
    expect(r.displays[0].vendor?.value).toMatchObject({ vendorId: null, label: '미확인', code: 'ZZZ', basis: 'none' });
    expect(r.displays[0].vendor?.note).toContain('ZZZ');
  });

  it('패널 시리얼이 없으면 iOS 26 안내 경고', () => {
    const r = buildReport(input('', '+-o Root  <class IORegistryEntry, id 1>\n  | {\n  |   "model" = <"iPhone18,1">\n  | }'));
    expect(r.device.marketingName?.value).toBe('iPhone 17 Pro');
    expect(r.warnings.join()).toContain('iOS 26');
  });

  it('최신 iOS 처럼 DesignCapacity 가 BatteryData 안에만 있어도 건강도를 계산한다', () => {
    const r = buildReport(
      input(battery('"CycleCount" = 88\n"MaxCapacity" = 100\n"BatteryData" = {"DesignCapacity"=3254,"FullChargeCapacity"=3003,"NominalChargeCapacity"=2951}')),
    );
    expect(r.batteries[0].healthPercent?.value).toBe(90.7);
    expect(r.batteries[0].designCapacity?.evidence[0].context).toContain('BatteryData.DesignCapacity');
    expect(r.batteries[0].healthPercent?.note).toBe('NominalChargeCapacity 2951 ÷ DesignCapacity 3254 × 100');
  });

  it('Manufacturer 코드가 있으면 시리얼 접두사보다 우선한다', () => {
    const r = buildReport(input(battery('"Serial" = "F5D000000000AA"\n"Manufacturer" = "SMP"')));
    expect(r.batteries[0].vendor?.value).toMatchObject({ vendorId: 'simplo', code: 'SMP' });
  });

  it('배터리 노드 밖의 Serial 키는 배터리 시리얼로 쓰지 않는다', () => {
    const r = buildReport(input('+-o Root  <class IORegistryEntry, id 1>\n  +-o Baseband  <class AppleBaseband, id 2>\n      {\n        "Serial" = "NOTBATTERY1"\n      }\n'));
    expect(r.batteries[0]?.serial).toBeUndefined();
  });
});

describe('매핑 테이블', () => {
  it('접두사 매칭', () => {
    expect(matchPrefix(DISPLAY_PANEL_PREFIXES, 'gvc123')?.vendorId).toBe('lg-display');
    expect(matchPrefix(DISPLAY_PANEL_PREFIXES, 'J5V...')?.vendorId).toBe('boe');
    expect(matchPrefix(BATTERY_SERIAL_PREFIXES, 'FG941520054Q689B7')?.vendorId).toBe('simplo');
    expect(matchPrefix(BATTERY_SERIAL_PREFIXES, 'XYZ')).toBeNull();
  });

  it('제조사 문자열 정규화', () => {
    expect(vendorFromName('SK Hynix')).toBe('sk-hynix');
    expect(vendorFromName('TOSHIBA')).toBe('kioxia');
    expect(vendorFromName('Sandisk         ')).toBe('sandisk-wd');
    expect(vendorFromName('LG')).toBeNull(); // LG Display / Innotek 구분 불가
    expect(marketingNameFor('iPhone17,5')).toBe('iPhone 16e');
  });

  it('용량 등급 반올림', () => {
    expect(storageTierGB(256060514304)).toBe(256);
    expect(storageTierGB(238 * 1024 ** 3)).toBe(256);
    expect(memoryTierGB(8053063680)).toBe(8);
    expect(memoryTierGB(12 * 1024 ** 3)).toBe(12);
    expect(storageTierGB(5e9)).toBeNull();
  });
});
