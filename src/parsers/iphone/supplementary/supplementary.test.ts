import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import plistXml from '../../../fixtures/sysdiagnose/logs/BatteryUI/BatteryUI.plist?raw';
import batteryLog from '../../../fixtures/sysdiagnose/logs/BatteryHealth/BatteryHealth.log?raw';
import sysctlText from '../../../fixtures/sysdiagnose/sysctl.txt?raw';
import disksText from '../../../fixtures/sysdiagnose/disks.txt?raw';
import { latestByKey } from '../metrics';
import { scanBatteryLogText } from './batteryHealthLog';
import { bestCapacity, parseHumanSize, scanDisksText } from './disks';
import { extractPlistBattery, parsePlist, parseXmlPlist, PlistError } from './plist';
import { scanSysctlText } from './sysctl';

describe('sysctl', () => {
  it('필요한 키만 줄 번호와 함께 읽는다', () => {
    const r = scanSysctlText('sysctl.txt', sysctlText);
    expect(r.values['hw.machine'].value).toBe('iPhone17,2');
    expect(r.values['hw.memsize'].value).toBe('8053063680');
    expect(r.values['kern.osversion'].evidence.line).toBe(11);
    expect(r.values['hw.ncpu']).toBeDefined();
    // v3: P/E 코어 수
    expect(r.values['hw.perflevel0.physicalcpu'].value).toBe('2');
    expect(r.values['hw.perflevel1.physicalcpu'].value).toBe('4');
  });
});

describe('disks', () => {
  it('df 형식의 Size 열에서 용량을 찾는다', () => {
    const r = scanDisksText('disks.txt', disksText);
    expect(r.candidates).toHaveLength(2);
    expect(bestCapacity(r)?.bytes).toBe(238 * 1024 ** 3);
  });

  it('diskutil 의 물리 디스크 표기를 우선한다', () => {
    const r = scanDisksText('disks.txt', 'Filesystem Size Used Avail Capacity Mounted on\n/dev/disk1s1 238Gi 1Gi 200Gi 1% /\n   0:  GUID_partition_scheme   *256.1 GB   disk0\n');
    expect(bestCapacity(r)).toMatchObject({ bytes: 256.1e9, wholeDisk: true });
  });

  it('크기 표기 파싱', () => {
    expect(parseHumanSize('238Gi')).toBe(238 * 1024 ** 3);
    expect(parseHumanSize('256G')).toBe(256e9);
    expect(parseHumanSize('1.5 TB')).toBe(1.5e12);
    expect(parseHumanSize('abc')).toBeNull();
  });
});

describe('BatteryHealth.log', () => {
  it('Key=값 형태를 줄마다 읽고 마지막 줄이 최신', () => {
    const r = scanBatteryLogText('BatteryHealth.log', batteryLog);
    const latest = latestByKey(r.samples);
    expect(latest.cycleCount?.value).toBe(310);
    expect(latest.nominalChargeCapacity?.value).toBe(4099);
    expect(latest.cycleCount?.evidence.line).toBe(2);
  });
});

describe('plist', () => {
  it('XML plist 를 파싱하고 키 줄 번호를 남긴다', () => {
    const parsed = parsePlist(new TextEncoder().encode(plistXml));
    expect(parsed.format).toBe('xml');
    expect(parsed.root).toMatchObject({ MaximumCapacityPercent: 89, CycleCount: 311, ServiceRecommended: false, Notes: 'Demo & test fixture' });
    const r = extractPlistBattery('BatteryUI.plist', parsed);
    const pct = r.samples.find((s) => s.key === 'maximumCapacityPercent');
    expect(pct?.evidence.line).toBe(5);
    expect(plistXml.split('\n')[4]).toContain('<key>MaximumCapacityPercent</key>');
  });

  it('바이너리 plist(bplist00)를 파싱한다 — Python plistlib 로 만든 픽스처', () => {
    const bytes = new Uint8Array(readFileSync(new URL('../../../fixtures/plist/BatteryHealth-binary.plist', import.meta.url)));
    const parsed = parsePlist(bytes);
    expect(parsed.format).toBe('binary');
    expect(parsed.root).toMatchObject({
      MaximumCapacityPercent: 91,
      CycleCount: 402,
      Label: '배터리',
      Ratio: 0.5,
      Flag: true,
      BatteryData: { DesignCapacity: 3254, NominalChargeCapacity: 2951, Manufacturer: 'SMP' },
    });
    const r = extractPlistBattery('b.plist', parsed);
    expect(latestByKey(r.samples).designCapacity?.evidence.text).toBe('BatteryData.DesignCapacity = 3254');
  });

  it('잘못된 plist 는 PlistError', () => {
    expect(() => parseXmlPlist('<plist><dict><key>a</key><integer>1</dict></plist>')).toThrow(PlistError);
    expect(() => parsePlist(new TextEncoder().encode('bplist00 too short'))).toThrow(PlistError);
  });
});
