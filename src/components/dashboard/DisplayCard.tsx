import type { DisplaySection } from '../../parsers/types';
import { SerialText } from '../common/ui';
import { PartCard } from './PartCard';
import { VendorVerdict } from './VendorVerdict';

export function DisplayCard({ display, delay }: { display: DisplaySection; delay: number }) {
  return (
    <PartCard
      area="area-display"
      tag="P-02"
      code="Display panel"
      title="디스플레이"
      icon="display"
      delay={delay}
      evidence={[
        { label: '패널 시리얼', evidence: display.panelSerial?.evidence, alternates: display.panelSerial?.alternates },
        { label: '제조사 판별', note: display.vendor?.note },
      ]}
    >
      <VendorVerdict
        field={display.vendor}
        role="display"
        empty="패널 시리얼(raw-panel-serial-number)이 로그에 없습니다. iOS 26 이후 sysdiagnose 에서는 이 값이 빠지는 경우가 있습니다."
      />
      {display.panelSerial ? (
        <div>
          <p className="text-[11.5px] text-muted">패널 시리얼 (앞 3자리로 판별)</p>
          <SerialText value={display.panelSerial.value} highlight={3} className="mt-0.5 block" />
        </div>
      ) : null}
    </PartCard>
  );
}
