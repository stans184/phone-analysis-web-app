import type { ChipInfo, Field, HardwareReport } from '../../parsers/common/types';
import { EvidenceAccordion } from '../evidence/EvidenceAccordion';
import { useMask } from '../common/mask';
import { CodeChip, ConfidenceTag, EmptyNote, StatList, type StatRow } from '../common/ui';
import { VendorLogo } from '../VendorLogo';
import { UnitHeading } from './parts';

/** 칩 한 개: 로고 · 이름 · 코드 · 신뢰도 · 설명 */
function ChipBlock({ field, testId }: { field: Field<ChipInfo>; testId: string }) {
  const mask = useMask();
  const v = field.value;
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      <div className="flex min-h-[44px] items-center rounded-xl bg-surface-2 px-3.5 py-2 ring-1 ring-line">
        <VendorLogo vendorId={v.vendorId} label={v.name} size="lg" />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="text-[15px] font-bold tracking-tight">{v.name}</span>
        {v.code ? <CodeChip>{v.code}</CodeChip> : null}
        <ConfidenceTag confidence={field.confidence} />
      </div>
      {field.note ? <p className="text-[12px] leading-[1.45] text-muted">{mask.text(field.note)}</p> : null}
    </div>
  );
}

export function SocDetail({ report }: { report: HardwareReport }) {
  const { ap, process, cores, modem, baseband, wireless } = report.soc;
  const galaxy = report.platform === 'galaxy';
  const rows: StatRow[] = [];
  if (process) {
    rows.push({
      label: '제조 공정',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {process.value} <ConfidenceTag confidence={process.confidence} />
        </span>
      ),
    });
  }
  if (cores) {
    rows.push({
      label: 'CPU 코어',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {cores.value.layout ? `${cores.value.total}코어 (${cores.value.layout})` : `${cores.value.total}코어`} <ConfidenceTag confidence={cores.confidence} />
        </span>
      ),
      sub: cores.note ? <span className="text-[11px] text-muted">{cores.note}</span> : undefined,
    });
  }
  if (baseband) rows.push({ label: '베이스밴드 버전', value: <span className="mono text-[12px] break-all">{baseband.value}</span> });

  if (!ap && !modem && !wireless && !rows.length) {
    return (
      <EmptyNote>
        {galaxy
          ? 'AP 정보(ro.soc.model · ro.board.platform)와 베이스밴드·Wi-Fi 드라이버 기록을 찾지 못했습니다.'
          : 'AP 칩 코드(IODeviceTree 의 compatible · platform-name)를 찾지 못했습니다 (IODeviceTree.txt 필요).'}
      </EmptyNote>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <UnitHeading>AP (시스템 온 칩)</UnitHeading>
        {ap ? <ChipBlock field={ap} testId="soc-ap" /> : <EmptyNote>AP 이름을 판별하지 못했습니다.</EmptyNote>}
        <StatList rows={rows} />
      </section>
      <section className="flex flex-col gap-4 border-t border-line pt-5">
        <UnitHeading>모뎀 (셀룰러)</UnitHeading>
        {modem ? <ChipBlock field={modem} testId="soc-modem" /> : <EmptyNote>모뎀 칩을 판별하지 못했습니다.</EmptyNote>}
      </section>
      <section className="flex flex-col gap-4 border-t border-line pt-5">
        <UnitHeading>Wi-Fi · Bluetooth</UnitHeading>
        {wireless ? <ChipBlock field={wireless} testId="soc-wireless" /> : <EmptyNote>무선 칩을 판별하지 못했습니다.</EmptyNote>}
      </section>
      <p className="text-[11.5px] leading-[1.55] text-muted">
        공정·코어 구성이 ‘추정’ 이면 로그가 아니라 칩 사양표(제조사 발표·보도) 기준입니다. 출시 전 칩은 보도 기준이라 실제와 다를 수 있습니다.
      </p>
      <EvidenceAccordion
        groups={[
          { label: 'AP', note: ap?.note, evidence: ap?.evidence, alternates: ap?.alternates },
          { label: '제조 공정', note: process?.note, evidence: process?.evidence },
          { label: 'CPU 코어', note: cores?.note, evidence: cores?.evidence },
          { label: '모뎀', note: modem?.note, evidence: modem?.evidence },
          { label: '베이스밴드', evidence: baseband?.evidence },
          { label: 'Wi-Fi · BT', note: wireless?.note, evidence: wireless?.evidence },
        ]}
      />
    </div>
  );
}
