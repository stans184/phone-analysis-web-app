import type { HardwareReport } from '../../parsers/types';
import { BatteryCard } from './BatteryCard';
import { CameraCard } from './CameraCard';
import { DisplayCard } from './DisplayCard';
import { MemoryCard } from './MemoryCard';
import { SourcesCard } from './SourcesCard';
import { StorageCard } from './StorageCard';
import { SummaryHeader } from './SummaryHeader';

const STEP = 60;

/** 한 화면 벤토 그리드: 데스크톱 3열 · 태블릿 2열 · 모바일 1열 */
export function Dashboard(props: {
  report: HardwareReport;
  masked: boolean;
  onToggleMask: () => void;
  onCopy: () => void;
  onNew: () => void;
}) {
  const { report } = props;
  return (
    <div className="flex flex-col gap-6" data-testid="dashboard">
      <SummaryHeader {...props} />
      <div className="bento">
        <BatteryCard battery={report.battery} delay={STEP} />
        <DisplayCard display={report.display} delay={STEP * 2} />
        <MemoryCard memory={report.memory} delay={STEP * 3} />
        <StorageCard storage={report.storage} delay={STEP * 4} />
        <SourcesCard report={report} delay={STEP * 5} />
        <CameraCard cameras={report.cameras} delay={STEP * 6} />
      </div>
    </div>
  );
}
