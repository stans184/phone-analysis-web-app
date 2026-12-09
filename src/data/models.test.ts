import { describe, expect, it } from 'vitest';
import { isInterestingIoregKey } from '../parsers/iphone/ioreg/keys';
import { scanIoregText } from '../parsers/iphone/ioreg/scanner';
import { buildReport, type AnalysisInput } from '../parsers/iphone/report';
import { galaxyExpectedParts, galaxyModelFor, galaxyModelKey, iphoneExpectedParts, marketingNameFor } from './deviceModels';
import { socKey, SOC_MODELS, socVendorFrom } from './socModels';

describe('최신 iPhone 식별자', () => {
  it.each([
    ['iPhone17,1', 'iPhone 16 Pro'],
    ['iPhone17,2', 'iPhone 16 Pro Max'],
    ['iPhone17,3', 'iPhone 16'],
    ['iPhone17,4', 'iPhone 16 Plus'],
    ['iPhone17,5', 'iPhone 16e'],
    ['iPhone18,1', 'iPhone 17 Pro'],
    ['iPhone18,2', 'iPhone 17 Pro Max'],
    ['iPhone18,3', 'iPhone 17'],
    ['iPhone18,4', 'iPhone Air'],
    ['iPhone18,5', 'iPhone 17e'],
    ['iPhone19,1', 'iPhone 18'],
    ['iPhone19,2', 'iPhone 18 Pro'],
    ['iPhone19,3', 'iPhone 18 Pro Max'],
    ['iPhone19,4', 'iPhone Duo'],
  ])('%s → %s', (id, name) => {
    expect(marketingNameFor(id)).toBe(name);
  });

  it('표에 없는 식별자는 null (화면에는 원문)', () => {
    expect(marketingNameFor('iPhone99,9')).toBeNull();
  });

  it('iPhone Duo 는 화면·배터리 2개를 기대한다', () => {
    expect(iphoneExpectedParts('iPhone19,4')).toEqual({ displays: 2, batteries: 2 });
    expect(iphoneExpectedParts('iPhone19,2')).toEqual({ displays: 1, batteries: 1 });
  });
});

describe('Galaxy 모델 코드', () => {
  it.each([
    ['SM-S942N', 'Galaxy S26', 'bar'],
    ['SM-S947B', 'Galaxy S26+', 'bar'],
    ['SM-S948U1', 'Galaxy S26 Ultra', 'bar'],
    ['SM-F971N', 'Galaxy Z Fold8', 'fold'],
    ['SM-F976B', 'Galaxy Z Fold8 Ultra', 'fold'],
    ['SM-F776U', 'Galaxy Z Flip8', 'flip'],
    ['SM-S928N', 'Galaxy S24 Ultra', 'bar'],
    ['SM-S938B', 'Galaxy S25 Ultra', 'bar'],
    ['SM-F956N', 'Galaxy Z Fold6', 'fold'],
    ['SM-F966N', 'Galaxy Z Fold7', 'fold'],
    ['SM-F741N', 'Galaxy Z Flip6', 'flip'],
    ['SM-F766N', 'Galaxy Z Flip7', 'flip'],
  ])('%s → %s', (code, name, form) => {
    expect(galaxyModelFor(code)).toMatchObject({ name, form });
  });

  it('지역 접미사 제거 · 대소문자 · 미등록 코드', () => {
    expect(galaxyModelKey('sm-s948n/ds')).toBe('SM-S948');
    expect(galaxyModelFor('SM-A566N')).toBeNull();
    expect(galaxyModelKey('Pixel 9')).toBeNull();
  });

  it('폴더블은 화면 2개를 기대한다', () => {
    expect(galaxyExpectedParts('SM-F976N')).toEqual({ displays: 2, batteries: 1 });
    expect(galaxyExpectedParts('SM-F776N')).toEqual({ displays: 2, batteries: 1 });
    expect(galaxyExpectedParts('SM-S948N')).toEqual({ displays: 1, batteries: 1 });
  });
});

describe('AP 코드', () => {
  it('코드 정규화와 제조사', () => {
    expect(SOC_MODELS[socKey('SM8750')!].name).toBe('Snapdragon 8 Elite');
    expect(SOC_MODELS[socKey('s5e9945')!].name).toBe('Exynos 2400');
    expect(SOC_MODELS[socKey('exynos2500')!].name).toBe('Exynos 2500');
    expect(socKey('canoe')).toBeNull();
    expect(socVendorFrom('QTI', 'SM8850')).toBe('qualcomm');
    expect(socVendorFrom('Samsung', 's5e9965')).toBe('exynos');
  });
});

describe('iPhone Duo: 노드가 다른 패널 · 배터리는 따로 만든다', () => {
  const tree = [
    '+-o Root  <class IORegistryEntry, id 1>',
    '  +-o product  <class IOService, id 2>',
    '  | {',
    '  |   "model" = <"iPhone19,4">',
    '  |   "raw-panel-serial-number" = <"G9N1111DUOMAIN">',
    '  | }',
    '  +-o product-secondary  <class IOService, id 3>',
    '    {',
    '      "raw-panel-serial-number" = <"GVC2222DUOSUB">',
    '    }',
  ].join('\n');
  const service = [
    '+-o Root  <class IORegistryEntry, id 1>',
    '  +-o AppleSmartBatteryManager  <class AppleSmartBatteryManager, id 2>',
    '    +-o AppleSmartBattery  <class AppleSmartBattery, id 3>',
    '    | {',
    '    |   "Serial" = "F5D0000DUOA01"',
    '    |   "DesignCapacity" = 2000',
    '    |   "NominalChargeCapacity" = 1900',
    '    | }',
    '    +-o AppleSmartBattery  <class AppleSmartBattery, id 4>',
    '      {',
    '        "Serial" = "FG90000DUOB02"',
    '        "DesignCapacity" = 1500',
    '        "NominalChargeCapacity" = 1200',
    '      }',
  ].join('\n');

  const input = (deviceTree: string, ioService: string): AnalysisInput => ({
    inputLabel: 't',
    sources: [
      { path: 'IODeviceTree.txt', kind: 'ioDeviceTree', size: 1, lines: 0, hits: 0, status: 'parsed' },
      { path: 'IOService.txt', kind: 'ioService', size: 1, lines: 0, hits: 0, status: 'parsed' },
    ],
    ioreg: [
      { file: 'IODeviceTree.txt', kind: 'ioDeviceTree', hits: scanIoregText(deviceTree, isInterestingIoregKey).hits },
      { file: 'IOService.txt', kind: 'ioService', hits: scanIoregText(ioService, isInterestingIoregKey).hits },
    ],
    analytics: [],
    batteryLogs: [],
    plists: [],
    sysctl: null,
    disks: null,
  });

  it('패널 2개 · 배터리 2개 (각각 제조사·건강도)', () => {
    const r = buildReport(input(tree, service));
    expect(r.device.marketingName?.value).toBe('iPhone Duo');
    expect(r.displays.map((d) => [d.roleLabel, d.vendor?.value.vendorId])).toEqual([
      ['디스플레이 1', 'samsung'],
      ['디스플레이 2', 'lg-display'],
    ]);
    expect(r.batteries.map((b) => [b.roleLabel, b.vendor?.value.vendorId, b.healthPercent?.value])).toEqual([
      ['배터리 1', 'desay', 95],
      ['배터리 2', 'simplo', 80],
    ]);
    expect(r.warnings).toEqual([]);
    expect(r.sensitiveValues).toEqual(expect.arrayContaining(['G9N1111DUOMAIN', 'GVC2222DUOSUB', 'F5D0000DUOA01', 'FG90000DUOB02']));
  });

  it('한쪽만 찾으면 안내 경고', () => {
    const oneTree = tree.split('\n').slice(0, 6).join('\n');
    const r = buildReport(input(oneTree, service.split('\n').slice(0, 9).join('\n')));
    expect(r.displays).toHaveLength(1);
    expect(r.batteries).toHaveLength(1);
    expect(r.warnings.join('\n')).toContain('화면이 2개이지만');
    expect(r.warnings.join('\n')).toContain('배터리가 2개이지만');
  });
});
