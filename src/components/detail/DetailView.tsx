import type { Theme } from '../../hooks/useTheme';
import type { DetailKey } from '../../lib/tiles';
import type { HardwareReport } from '../../parsers/common/types';
import type { IconName } from '../common/Icon';
import { BatteryDetail } from './BatteryDetail';
import { CameraDetail } from './CameraDetail';
import { InfoDetail } from './InfoDetail';
import { DisplayDetail, MemoryDetail, StorageDetail } from './parts';

export interface DetailMeta {
  code: string;
  en: string;
  title: string;
  icon: IconName;
}

export function detailMeta(key: DetailKey, report: HardwareReport): DetailMeta {
  const galaxy = report.platform === 'galaxy';
  switch (key) {
    case 'battery':
      return { code: 'P-01', en: 'Battery', title: report.batteries.length > 1 ? `배터리 ×${report.batteries.length}` : '배터리', icon: 'battery' };
    case 'display':
      return { code: 'P-02', en: 'Display panel', title: report.displays.length > 1 ? `디스플레이 ×${report.displays.length}` : '디스플레이', icon: 'display' };
    case 'memory':
      return { code: 'P-03', en: report.device.soc ? 'DRAM · SoC' : 'DRAM', title: report.device.soc ? '메모리 · AP' : '메모리 (DRAM)', icon: 'chip' };
    case 'storage':
      return { code: 'P-04', en: galaxy ? 'UFS' : 'NAND flash', title: galaxy ? '스토리지 (UFS)' : '스토리지 (NAND)', icon: 'storage' };
    case 'camera':
      return { code: 'P-05', en: 'Camera', title: '카메라', icon: 'camera' };
    case 'info':
      return { code: 'INFO', en: 'Device · Sources', title: '기기 정보 · 분석 기록', icon: 'info' };
  }
}

export interface DetailViewProps {
  detail: DetailKey;
  report: HardwareReport;
  theme: Theme;
  onToggleTheme: () => void;
  onGuide: () => void;
}

export function DetailView({ detail, report, theme, onToggleTheme, onGuide }: DetailViewProps) {
  switch (detail) {
    case 'battery':
      return <BatteryDetail report={report} />;
    case 'display':
      return <DisplayDetail report={report} />;
    case 'memory':
      return <MemoryDetail report={report} />;
    case 'storage':
      return <StorageDetail report={report} />;
    case 'camera':
      return <CameraDetail report={report} />;
    case 'info':
      return <InfoDetail report={report} theme={theme} onToggleTheme={onToggleTheme} onGuide={onGuide} />;
  }
}
