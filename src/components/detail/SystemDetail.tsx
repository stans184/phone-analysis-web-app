import type { HardwareReport, PanicSummary, Field } from '../../parsers/common/types';
import { EvidenceAccordion } from '../evidence/EvidenceAccordion';
import { Icon } from '../common/Icon';
import { useMask } from '../common/mask';
import { CodeChip, ConfidenceTag, EmptyNote, StatList, type StatRow } from '../common/ui';
import { VendorLogo } from '../VendorLogo';
import { UnitHeading } from './parts';

function PanicBlock({ panics, galaxy }: { panics: Field<PanicSummary> | undefined; galaxy: boolean }) {
  const mask = useMask();
  if (!panics) {
    return (
      <EmptyNote>
        {galaxy
          ? '커널 로그 구간을 찾지 못해 패닉 기록을 확인할 수 없습니다.'
          : '패닉 기록 폴더(crashes_and_spins)가 입력에 없어 확인할 수 없습니다. sysdiagnose 압축 파일 전체를 넣어 주세요.'}
      </EmptyNote>
    );
  }
  const p = panics.value;
  const ok = p.count === 0;
  return (
    <div className="flex flex-col gap-3" data-testid="panic-summary">
      <p className={`flex items-center gap-2 text-[20px] font-bold tracking-tight ${ok ? 'text-good-ink' : 'text-warning-ink'}`}>
        <Icon name={ok ? 'checkCircle' : 'alert'} className="size-6" />
        {ok ? '정상 · 패닉 0건' : `커널 패닉 ${p.count}건`}
      </p>
      {!ok ? (
        <StatList
          columns={1}
          rows={[
            ...(p.latest ? [{ label: '가장 최근', value: <span className="mono text-[12.5px]">{p.latest}</span> }] : []),
            ...(p.reason ? [{ label: '원인 (첫 줄)', value: <span className="mono text-[12px] break-all">{mask.text(p.reason)}</span> }] : []),
          ]}
        />
      ) : null}
      {panics.note ? <p className="text-[12px] leading-[1.45] text-muted">{mask.text(panics.note)}</p> : null}
      {p.files.length > 1 ? (
        <ul className="mono flex flex-col gap-0.5 text-[11px] text-ink-2">
          {p.files.slice(0, 6).map((f) => (
            <li key={f} className="truncate">
              {f}
            </li>
          ))}
          {p.files.length > 6 ? <li className="text-muted">외 {p.files.length - 6}개</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

export function SystemDetail({ report }: { report: HardwareReport }) {
  const mask = useMask();
  const { panics, bootReason, warrantyBit, verifiedBoot, region, boardCode, revision, misc } = report.system;
  const galaxy = report.platform === 'galaxy';
  const rows: StatRow[] = [];
  if (warrantyBit) {
    const ok = warrantyBit.value === '0x0';
    rows.push({
      label: 'Knox 보증 비트',
      value: (
        <span className={`inline-flex items-center gap-1.5 font-bold ${ok ? 'text-good-ink' : 'text-warning-ink'}`} data-testid="knox">
          <Icon name={ok ? 'checkCircle' : 'alert'} className="size-4" />
          {warrantyBit.value}
        </span>
      ),
      sub: warrantyBit.note ? <span className="text-[11px] text-muted">{warrantyBit.note}</span> : undefined,
    });
  }
  if (verifiedBoot) rows.push({ label: '부팅 검증 상태', value: verifiedBoot.value, hint: 'ro.boot.verifiedbootstate (green = 공식 펌웨어)' });
  if (bootReason) rows.push({ label: '마지막 부팅 사유', value: <span className="mono text-[12.5px] break-all">{bootReason.value}</span> });
  if (region) {
    rows.push({
      label: galaxy ? 'CSC (판매 지역)' : '판매 지역',
      value: (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {region.value.label ?? '코드표에 없음'} <CodeChip>{region.value.code}</CodeChip>
        </span>
      ),
    });
  }
  if (boardCode) rows.push({ label: galaxy ? '보드 이름' : '보드 코드명', value: <span className="mono text-[12.5px]">{boardCode.value}</span> });
  if (revision) rows.push({ label: '하드웨어 리비전', value: <span className="mono text-[12.5px]">{revision.value}</span> });

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4">
        <UnitHeading>커널 패닉</UnitHeading>
        <PanicBlock panics={panics} galaxy={galaxy} />
      </section>

      {rows.length ? (
        <section className="flex flex-col gap-4 border-t border-line pt-5">
          <UnitHeading>{galaxy ? '보안 · 출시 정보' : '출시 정보'}</UnitHeading>
          <StatList rows={rows} />
        </section>
      ) : null}

      <section className="flex flex-col gap-3 border-t border-line pt-5">
        <UnitHeading>기타 하드웨어</UnitHeading>
        {misc.length ? (
          <ul className="flex flex-col divide-y divide-line" data-testid="misc-list">
            {misc.map((m) => (
              <li key={m.key} className="flex flex-col gap-1 py-2.5">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[14px] font-bold">{m.label}</span>
                  {m.vendor ? <VendorLogo vendorId={m.vendor.value.vendorId} label={m.vendor.value.label} /> : null}
                  {m.vendor ? <ConfidenceTag confidence={m.vendor.confidence} /> : null}
                </span>
                <span className="text-[12.5px] text-ink-2">{mask.text(m.detail.value)}</span>
                {m.vendor?.note ? <span className="text-[11.5px] leading-[1.45] text-muted">{mask.text(m.vendor.note)}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyNote>
            {galaxy
              ? 'UWB · NFC · 지문 · 진동 · USB 서비스 기록을 찾지 못했습니다.'
              : 'ioreg 에서 UWB · NFC · Face ID · 햅틱 · 오디오 앰프 · USB-C 드라이버 노드를 찾지 못했습니다 (IOService.txt 필요).'}
          </EmptyNote>
        )}
        <p className="text-[11.5px] leading-[1.55] text-muted">로그에 흔적이 없다고 해서 부품이 없다는 뜻은 아닙니다. 로그 종류·OS 버전에 따라 기록되지 않을 수 있습니다.</p>
      </section>

      <EvidenceAccordion
        groups={[
          { label: '패닉 기록', note: panics?.note, evidence: panics?.evidence },
          { label: 'Knox 보증 비트', evidence: warrantyBit?.evidence },
          { label: '부팅 검증', evidence: verifiedBoot?.evidence },
          { label: '부팅 사유', evidence: bootReason?.evidence },
          { label: '판매 지역', note: region?.note, evidence: region?.evidence },
          { label: '보드', evidence: boardCode?.evidence },
          { label: '리비전', evidence: revision?.evidence },
          ...misc.map((m) => ({ label: m.label, note: m.vendor?.note, evidence: [...m.detail.evidence, ...(m.vendor?.evidence ?? [])] })),
        ]}
      />
    </div>
  );
}
