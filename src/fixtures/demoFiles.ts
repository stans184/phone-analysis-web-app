/**
 * 데모 모드와 테스트가 함께 쓰는 가상 sysdiagnose 파일 묶음.
 * 시리얼·식별자는 모두 지어낸 값이다 (DEMO 표기 포함).
 */
import ioDeviceTree from './sysdiagnose/ioreg/IODeviceTree.txt?raw';
import ioService from './sysdiagnose/ioreg/IOService.txt?raw';
import analyticsNew from './sysdiagnose/crashes_and_spins/Analytics-2026-12-01-090012.ips.ca.synced?raw';
import analyticsOld from './sysdiagnose/crashes_and_spins/Analytics-2026-11-30-090008.ips.ca.synced?raw';
import batteryHealthLog from './sysdiagnose/logs/BatteryHealth/BatteryHealth.log?raw';
import batteryUiPlist from './sysdiagnose/logs/BatteryUI/BatteryUI.plist?raw';
import sysctl from './sysdiagnose/sysctl.txt?raw';
import disks from './sysdiagnose/disks.txt?raw';

export const DEMO_ROOT = 'sysdiagnose_2026.12.01_09-00-12+0900_iPhone-OS_iPhone_23B85';

export const DEMO_FILES: { path: string; text: string }[] = [
  { path: `${DEMO_ROOT}/ioreg/IODeviceTree.txt`, text: ioDeviceTree },
  { path: `${DEMO_ROOT}/ioreg/IOService.txt`, text: ioService },
  { path: `${DEMO_ROOT}/crashes_and_spins/Analytics-2026-12-01-090012.ips.ca.synced`, text: analyticsNew },
  { path: `${DEMO_ROOT}/crashes_and_spins/Analytics-2026-11-30-090008.ips.ca.synced`, text: analyticsOld },
  { path: `${DEMO_ROOT}/logs/BatteryHealth/BatteryHealth.log`, text: batteryHealthLog },
  { path: `${DEMO_ROOT}/logs/BatteryUI/BatteryUI.plist`, text: batteryUiPlist },
  { path: `${DEMO_ROOT}/sysctl.txt`, text: sysctl },
  { path: `${DEMO_ROOT}/disks.txt`, text: disks },
];

/** 워커에 넘길 수 있도록 Blob 으로 감싼다. */
export function demoInputFiles(): { path: string; blob: Blob }[] {
  return DEMO_FILES.map((f) => ({ path: f.path, blob: new Blob([f.text], { type: 'text/plain' }) }));
}
