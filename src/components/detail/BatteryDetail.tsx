import { formatMah, formatNumber, formatPercent } from '../../lib/format';
import { HEALTH_LABEL } from '../../lib/tiles';
import type { BatteryUnit, HardwareReport } from '../../parsers/common/types';
import { EvidenceAccordion } from '../evidence/EvidenceAccordion';
import { useMask } from '../common/mask';
import { Alternates, ConfidenceTag, EmptyNote, SerialText, StatList, type StatRow } from '../common/ui';
import { CapacityBars } from './CapacityBars';
import { HealthMeter } from './HealthMeter';
import { UnitHeading } from './parts';
import { VendorVerdict } from './VendorVerdict';

function Formula({ unit }: { unit: BatteryUnit }) {
  const mask = useMask();
  if (unit.healthMethod === 'nominal-design' && unit.nominalChargeCapacity && unit.designCapacity) {
    return (
      <p className="mono mt-1 text-[10.5px] text-muted">
        Nominal ÷ Design: {formatNumber(unit.nominalChargeCapacity.value)} ÷ {formatNumber(unit.designCapacity.value)} mAh × 100
      </p>
    );
  }
  if (unit.healthMethod === 'asoc' || unit.healthMethod === 'state-of-health') {
    return (
      <p className="mt-1.5 text-[11.5px] leading-[1.5] text-muted">
        <span className="mono text-[10.5px] text-ink-2">{unit.healthMethod === 'asoc' ? 'mSavedBatteryAsoc' : 'batteryStateOfHealth'}</span> 값을 그대로
        표시합니다. {unit.healthPercent?.note ? mask.text(unit.healthPercent.note) : null}
      </p>
    );
  }
  return null;
}

function BatteryUnitView({ unit, platform, showRole }: { unit: BatteryUnit; platform: HardwareReport['platform']; showRole: boolean }) {
  const health = unit.healthPercent?.value;
  const shown = health ?? unit.maximumCapacityPercent?.value;
  const label = unit.healthMethod ? HEALTH_LABEL[unit.healthMethod] : 'iOS 표시 최대 용량';

  const rows: StatRow[] = [];
  if (unit.cycleCount) {
    rows.push({
      label: '충전 사이클',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {formatNumber(unit.cycleCount.value)}회 <ConfidenceTag confidence={unit.cycleCount.confidence} />
        </span>
      ),
      sub: unit.cycleCount.confidence === 'estimated' ? <span className="text-[11px] text-muted">사용량 ÷ 100 으로 환산</span> : <Alternates items={unit.cycleCount.alternates} unit="회" />,
    });
  }
  if (unit.maximumCapacityPercent && health !== undefined) {
    rows.push({ label: 'iOS 표시 최대 용량', value: formatPercent(unit.maximumCapacityPercent.value), hint: '설정 › 배터리 › 배터리 성능 상태에 보이는 값' });
  }
  if (unit.designCapacity) rows.push({ label: '설계 용량', value: formatMah(unit.designCapacity.value) });
  const estimated = (f: { confidence: string } | undefined) => (f?.confidence === 'estimated' ? <ConfidenceTag confidence="estimated" /> : null);
  if (unit.maxTemperature) {
    rows.push({
      label: '기록된 최고 온도',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {unit.maxTemperature.value}°C {estimated(unit.maxTemperature)}
        </span>
      ),
      sub: unit.maxTemperature.confidence === 'derived' ? <span className="text-[11px] text-muted">0.1°C 단위 원값 ÷ 10</span> : undefined,
    });
  }
  if (unit.minTemperature) {
    rows.push({
      label: '기록된 최저 온도',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {unit.minTemperature.value}°C {estimated(unit.minTemperature)}
        </span>
      ),
    });
  }
  if (unit.operatingHours) {
    rows.push({
      label: '총 가동 시간',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {formatNumber(unit.operatingHours.value)}시간 {estimated(unit.operatingHours)}
        </span>
      ),
      hint: 'LifetimeData TotalOperatingTime',
    });
  }
  if (unit.maxChargeCurrent) {
    rows.push({ label: '최대 충전 전류', value: `${formatNumber(unit.maxChargeCurrent.value)}mA`, hint: platform === 'galaxy' ? 'mSavedBatteryMaxCurrent' : 'LifetimeData MaximumChargeCurrent' });
  }
  if (unit.maxPackVoltage) rows.push({ label: '최대 팩 전압', value: `${formatNumber(unit.maxPackVoltage.value)}mV`, hint: 'LifetimeData MaximumPackVoltage' });
  if (unit.firstUseDate) rows.push({ label: '첫 사용일', value: unit.firstUseDate.value });
  if (unit.manufactureDate) rows.push({ label: '제조일', value: unit.manufactureDate.value });
  if (unit.usageRaw) rows.push({ label: '사용량 원값', value: <span className="mono text-[13px]">{formatNumber(unit.usageRaw.value)}</span>, hint: 'mSavedBatteryUsage' });

  return (
    <section className="flex flex-col gap-4" data-testid="battery-unit">
      {showRole ? <UnitHeading>{unit.roleLabel}</UnitHeading> : null}
      {shown !== undefined ? (
        <div>
          <p className="text-[12px] font-medium text-muted">{health !== undefined ? label : 'iOS 표시 최대 용량'}</p>
          <p className="mt-0.5 text-[56px] leading-[0.95] font-bold tracking-[-0.04em] text-ink" data-testid="battery-health">
            {shown % 1 === 0 ? shown : shown.toFixed(1)}
            <span className="ml-1 text-[24px] font-semibold tracking-normal text-ink-2">%</span>
          </p>
          <HealthMeter percent={shown} />
          <Formula unit={unit} />
        </div>
      ) : (
        <EmptyNote>
          {platform === 'galaxy'
            ? '배터리 수명 값(mSavedBatteryAsoc)을 찾지 못했습니다.'
            : 'DesignCapacity 또는 NominalChargeCapacity 를 찾지 못해 건강도를 계산하지 못했습니다.'}
        </EmptyNote>
      )}

      {unit.cycleCount?.note && unit.cycleCount.confidence === 'estimated' ? (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-[11.5px] leading-[1.55] text-ink-2 ring-1 ring-line">{unit.cycleCount.note}</p>
      ) : null}
      <StatList rows={rows} />
      <CapacityBars battery={unit} />

      {unit.vendor || unit.serial ? (
        <div className="flex flex-col gap-2.5 border-t border-line pt-4">
          <p className="text-[11.5px] text-muted">셀 제조사</p>
          <VendorVerdict field={unit.vendor} role="battery" empty="배터리 제조사 정보를 찾지 못했습니다." />
          {unit.serial ? (
            <p className="flex flex-wrap items-baseline gap-x-2 text-[12px] text-muted">
              시리얼 <SerialText value={unit.serial.value} highlight={unit.vendor?.value.basis === 'prefix' ? 3 : 0} />
            </p>
          ) : null}
        </div>
      ) : null}

      <EvidenceAccordion
        groups={[
          { label: label, note: unit.healthPercent?.note, evidence: unit.healthPercent?.evidence },
          { label: '충전 사이클', note: unit.cycleCount?.confidence === 'estimated' ? undefined : unit.cycleCount?.note, evidence: unit.cycleCount?.evidence, alternates: unit.cycleCount?.alternates },
          { label: '사용량 원값', evidence: unit.usageRaw?.evidence },
          { label: '설계 용량', note: unit.designCapacity?.note, evidence: unit.designCapacity?.evidence, alternates: unit.designCapacity?.alternates },
          { label: 'NominalChargeCapacity', evidence: unit.nominalChargeCapacity?.evidence, alternates: unit.nominalChargeCapacity?.alternates },
          { label: 'MaximumCapacityPercent', evidence: unit.maximumCapacityPercent?.evidence, alternates: unit.maximumCapacityPercent?.alternates },
          { label: 'MaximumFCC', evidence: unit.maximumFcc?.evidence },
          { label: 'AppleRawMaxCapacity', evidence: unit.rawMaxCapacity?.evidence },
          { label: '최고 온도', note: unit.maxTemperature?.note, evidence: unit.maxTemperature?.evidence },
          { label: '최저 온도', note: unit.minTemperature?.note, evidence: unit.minTemperature?.evidence },
          { label: '총 가동 시간', note: unit.operatingHours?.note, evidence: unit.operatingHours?.evidence },
          { label: '최대 충전 전류', note: unit.maxChargeCurrent?.note, evidence: unit.maxChargeCurrent?.evidence },
          { label: '최대 팩 전압', note: unit.maxPackVoltage?.note, evidence: unit.maxPackVoltage?.evidence },
          { label: '첫 사용일', evidence: unit.firstUseDate?.evidence },
          { label: '제조일', evidence: unit.manufactureDate?.evidence },
          { label: '배터리 시리얼', evidence: unit.serial?.evidence, alternates: unit.serial?.alternates },
          { label: '제조사 판별', note: unit.vendor?.note, evidence: unit.vendor?.evidence },
        ]}
      />
    </section>
  );
}

export function BatteryDetail({ report }: { report: HardwareReport }) {
  const units = report.batteries;
  if (!units.length) {
    return (
      <EmptyNote>
        {report.platform === 'galaxy'
          ? 'dumpsys battery 에서 배터리 수명 값을 찾지 못했습니다. 개발자 옵션 › 버그 신고에서 “전체 보고서”로 만든 파일을 넣어 주세요.'
          : '배터리 값을 찾지 못했습니다. ioreg 폴더의 IOService.txt 또는 Analytics 파일이 필요합니다.'}
      </EmptyNote>
    );
  }
  return (
    <div className="flex flex-col gap-7">
      {units.map((u) => (
        <BatteryUnitView key={u.roleLabel} unit={u} platform={report.platform} showRole={units.length > 1} />
      ))}
      {report.expected.batteries > units.length ? (
        <EmptyNote>이 모델은 배터리가 {report.expected.batteries}개이지만 로그에서 {units.length}개만 구분했습니다.</EmptyNote>
      ) : null}
    </div>
  );
}
