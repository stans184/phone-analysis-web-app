import { describe, expect, it } from 'vitest';
import ioService from '../../../fixtures/sysdiagnose/ioreg/IOService.txt?raw';
import ioDeviceTree from '../../../fixtures/sysdiagnose/ioreg/IODeviceTree.txt?raw';
import { isInterestingIoregKey } from './keys';
import { scanIoregText } from './scanner';

describe('IoregScanner', () => {
  it('노드 스택으로 클래스와 경로를 추적한다', () => {
    const { hits, nodeCount } = scanIoregText(ioService, isInterestingIoregKey);
    expect(nodeCount).toBeGreaterThan(10);
    const cycle = hits.find((h) => h.key === 'CycleCount');
    expect(cycle).toMatchObject({ raw: '312', className: 'AppleSmartBattery', nodeName: 'AppleSmartBattery' });
    expect(cycle?.nodePath).toBe('Root › D94AP › AppleARMPE › charger › AppleSmartBatteryManager › AppleSmartBattery');
    expect(ioService.split('\n')[cycle!.line - 1]).toContain('"CycleCount" = 312');
  });

  it('형제 노드로 넘어가면 스택을 올바르게 되돌린다', () => {
    const { hits } = scanIoregText(ioService, isInterestingIoregKey);
    const usbSerial = hits.find((h) => h.key === 'Serial Number' && h.raw.includes('ACC00000DEMO'));
    expect(usbSerial?.nodePath).toBe('Root › D94AP › AppleARMPE › arm-io@10F00000 › usb-drd0@2280000 › AppleUSBHostDevice');
    const media = hits.find((h) => h.key === 'Size');
    expect(media?.className).toBe('IOMedia');
  });

  it('관심 키만 보관하고 근거 줄에서 트리 기호를 제거한다', () => {
    const { hits } = scanIoregText(ioDeviceTree, isInterestingIoregKey);
    expect(hits.some((h) => h.key === 'AAPL,phandle')).toBe(false);
    const panel = hits.find((h) => h.key === 'raw-panel-serial-number');
    expect(panel?.text).toBe('"raw-panel-serial-number" = <"G9N4283A1QZ2PLK1C+DE14283A1XN7+PROD+8B2E0C11">');
    expect(panel?.nodeName).toBe('product');
    expect(hits.find((h) => h.key === 'dram-vendor')?.nodeName).toBe('chosen');
  });

  it('노드 구조가 없는 텍스트에서도 키를 찾는다 (폴백)', () => {
    const { hits, nodeCount } = scanIoregText('  "raw-panel-serial-number" = <"GVC123">\n"CycleCount" = 5', isInterestingIoregKey);
    expect(nodeCount).toBe(0);
    expect(hits.map((h) => [h.key, h.nodeName])).toEqual([
      ['raw-panel-serial-number', null],
      ['CycleCount', null],
    ]);
  });
});
