import { formatNumber, formatPercent } from '../../lib/format';
import type { BatterySection } from '../../parsers/types';
import { Alternates, EmptyNote, SerialText, StatList, StatusBadge, type StatRow } from '../common/ui';
import { CapacityBars } from './CapacityBars';
import { HEALTH_THRESHOLD, HealthMeter } from './HealthMeter';
import { PartCard } from './PartCard';
import { VendorVerdict } from './VendorVerdict';

export function BatteryCard({ battery, delay }: { battery: BatterySection; delay: number }) {
  const health = battery.healthPercent?.value;
  const shown = health ?? battery.maximumCapacityPercent?.value;
  const good = shown !== undefined && shown >= HEALTH_THRESHOLD;

  const rows: StatRow[] = [];
  if (battery.cycleCount) {
    rows.push({
      label: '충전 사이클',
      value: `${formatNumber(battery.cycleCount.value)}회`,
      sub: <Alternates items={battery.cycleCount.alternates} unit="회" />,
    });
  }
  if (battery.maximumCapacityPercent && health !== undefined) {
    rows.push({
      label: 'iOS 표시 최대 용량',
      value: formatPercent(battery.maximumCapacityPercent.value),
      hint: '설정 › 배터리 › 배터리 성능 상태에 보이는 값',
      sub: <Alternates items={battery.maximumCapacityPercent.alternates} unit="%" />,
    });
  }
  const formula =
    battery.nominalChargeCapacity && battery.designCapacity
      ? `${formatNumber(battery.nominalChargeCapacity.value)} ÷ ${formatNumber(battery.designCapacity.value)} mAh × 100`
      : undefined;

  return (
    <PartCard
      area="area-battery"
      tag="P-01"
      code="Battery"
      title="배터리"
      icon="battery"
      delay={delay}
      verdict={
        shown === undefined ? (
          <StatusBadge tone="neutral" icon="help">
            계산 불가
          </StatusBadge>
        ) : good ? (
          <StatusBadge tone="good" icon="checkCircle">
            양호 · {HEALTH_THRESHOLD}% 이상
          </StatusBadge>
        ) : (
          <StatusBadge tone="warning" icon="alert">
            서비스 권장 · {HEALTH_THRESHOLD}% 미만
          </StatusBadge>
        )
      }
      evidence={[
        { label: '건강도 계산', note: battery.healthPercent?.note, evidence: [] },
        { label: 'DesignCapacity', evidence: battery.designCapacity?.evidence, alternates: battery.designCapacity?.alternates },
        { label: 'NominalChargeCapacity', evidence: battery.nominalChargeCapacity?.evidence, alternates: battery.nominalChargeCapacity?.alternates },
        { label: 'CycleCount', evidence: battery.cycleCount?.evidence, alternates: battery.cycleCount?.alternates },
        { label: 'MaximumCapacityPercent', evidence: battery.maximumCapacityPercent?.evidence, alternates: battery.maximumCapacityPercent?.alternates },
        { label: 'MaximumFCC', evidence: battery.maximumFcc?.evidence },
        { label: 'AppleRawMaxCapacity', evidence: battery.rawMaxCapacity?.evidence },
        { label: '배터리 시리얼', evidence: battery.serial?.evidence, alternates: battery.serial?.alternates },
        { label: '제조사 판별', note: battery.vendor?.note, evidence: battery.vendor?.evidence },
      ]}
    >
      {shown !== undefined ? (
        <div>
          <p className="text-[12px] font-medium text-muted">{health !== undefined ? '건강도 (계산값)' : 'iOS 표시 최대 용량'}</p>
          <p className="mt-0.5 text-[64px] leading-[0.95] font-bold tracking-[-0.04em] text-ink" data-testid="battery-health">
            {shown % 1 === 0 ? shown : shown.toFixed(1)}
            <span className="ml-1 text-[28px] font-semibold tracking-normal text-ink-2">%</span>
          </p>
          <HealthMeter percent={shown} />
          {formula ? (
            <p className="mono mt-1 text-[10.5px] text-muted">
              Nominal ÷ Design: {formula}
            </p>
          ) : null}
        </div>
      ) : (
        <EmptyNote>DesignCapacity 또는 NominalChargeCapacity 를 찾지 못해 건강도를 계산하지 못했습니다.</EmptyNote>
      )}

      <StatList rows={rows} />
      <CapacityBars battery={battery} />

      <div className="mt-auto flex flex-col gap-2.5 border-t border-line pt-4">
        <p className="text-[11.5px] text-muted">셀 제조사</p>
        <VendorVerdict field={battery.vendor} role="battery" empty="배터리 시리얼이나 Manufacturer 키를 찾지 못했습니다." />
        {battery.serial ? (
          <p className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-muted">
            시리얼 <SerialText value={battery.serial.value} highlight={battery.vendor?.value.basis === 'prefix' ? 3 : 0} />
          </p>
        ) : null}
      </div>
    </PartCard>
  );
}
