import type { ReactNode } from 'react';
import { formatMemory, formatStorage } from '../../lib/format';
import type { HardwareReport } from '../../parsers/common/types';
import { EvidenceAccordion } from '../evidence/EvidenceAccordion';
import { ConfidenceTag, EmptyNote, SerialText, StatList, type StatRow } from '../common/ui';
import { VendorLogo } from '../VendorLogo';
import { VendorVerdict } from './VendorVerdict';

/** 듀얼 부품(메인/커버 등) 구분 제목 */
export function UnitHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-[13px] font-bold tracking-tight text-ink">
      <span className="h-px w-4 bg-accent" aria-hidden="true" />
      {children}
    </h3>
  );
}

function BigValue({ value, unit, confidence }: { value: string | null; unit?: string | null; confidence?: Parameters<typeof ConfidenceTag>[0]['confidence'] }) {
  if (!value && !unit) return null;
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
      {value ? <span className="text-[30px] leading-none font-bold tracking-tight">{value}</span> : null}
      {unit ? <span className="mono pb-0.5 text-[13px] text-ink-2">{unit}</span> : null}
      {confidence ? <ConfidenceTag confidence={confidence} /> : null}
    </div>
  );
}

export function DisplayDetail({ report }: { report: HardwareReport }) {
  const units = report.displays;
  const galaxy = report.platform === 'galaxy';
  if (!units.length) {
    return (
      <EmptyNote>
        {galaxy
          ? '디스플레이 정보(dumpsys display · SurfaceFlinger · 패널 이름)를 찾지 못했습니다.'
          : '패널 시리얼(raw-panel-serial-number)이 로그에 없습니다. iOS 26 이후 sysdiagnose 에서는 이 값이 빠지는 경우가 있습니다.'}
      </EmptyNote>
    );
  }
  return (
    <div className="flex flex-col gap-7">
      {units.map((d) => {
        const rows: StatRow[] = [];
        if (d.resolution) rows.push({ label: '해상도', value: d.resolution.value });
        if (d.refreshRate) rows.push({ label: '최대 주사율', value: `${d.refreshRate.value}Hz` });
        if (d.panelId) rows.push({ label: '패널 이름', value: <span className="mono text-[12.5px] break-all">{d.panelId.value}</span> });
        return (
          <section key={d.roleLabel} className="flex flex-col gap-4" data-testid="display-unit">
            {units.length > 1 ? <UnitHeading>{d.roleLabel}</UnitHeading> : null}
            <VendorVerdict
              field={d.vendor}
              role="display"
              empty={galaxy ? '패널 제조사를 알 수 있는 패널 이름·제조사 ID 가 없습니다.' : '패널 시리얼이 없어 제조사를 판별하지 못했습니다.'}
            />
            <StatList rows={rows} />
            {d.panelSerial ? (
              <div>
                <p className="text-[11.5px] text-muted">패널 시리얼 (앞 3자리로 판별)</p>
                <SerialText value={d.panelSerial.value} highlight={3} className="mt-0.5 block" />
              </div>
            ) : null}
            <EvidenceAccordion
              groups={[
                { label: '패널 이름', evidence: d.panelId?.evidence, alternates: d.panelId?.alternates },
                { label: '패널 시리얼', evidence: d.panelSerial?.evidence, alternates: d.panelSerial?.alternates },
                { label: '해상도', evidence: d.resolution?.evidence },
                { label: '주사율', note: d.refreshRate?.note, evidence: d.refreshRate?.evidence },
                { label: '제조사 판별', note: d.vendor?.note, evidence: d.vendor?.evidence },
              ]}
            />
          </section>
        );
      })}
      {report.expected.displays > units.length ? (
        <EmptyNote>이 모델은 화면이 {report.expected.displays}개이지만 로그에서 {units.length}개만 구분했습니다.</EmptyNote>
      ) : null}
    </div>
  );
}

export function MemoryDetail({ report }: { report: HardwareReport }) {
  const { memory } = report;
  const soc = report.device.soc;
  return (
    <div className="flex flex-col gap-4">
      <VendorVerdict
        field={memory.vendor}
        role="memory"
        empty={report.platform === 'galaxy' ? 'DRAM 제조사 줄(dumpstate_board 의 DDR 정보 등)을 찾지 못했습니다.' : 'dram-vendor 키를 찾지 못했습니다 (IODeviceTree.txt 필요).'}
      />
      <BigValue value={formatMemory(memory.sizeBytes?.value)} unit={memory.type?.value} confidence={memory.sizeBytes?.confidence} />
      {memory.sizeBytes?.note ? <p className="text-[11.5px] leading-[1.5] text-muted">{memory.sizeBytes.note}</p> : null}

      {soc ? (
        <section className="flex flex-col gap-2.5 border-t border-line pt-4" data-testid="soc">
          <p className="text-[11.5px] text-muted">AP (시스템 온 칩)</p>
          <div className="flex min-h-[44px] items-center rounded-xl bg-surface-2 px-3.5 py-2 ring-1 ring-line">
            <VendorLogo vendorId={soc.value.vendorId} label={soc.value.name} size="lg" />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="text-[15px] font-bold tracking-tight">{soc.value.name}</span>
            {soc.value.code ? <span className="mono text-[12px] text-ink-2">{soc.value.code}</span> : null}
            <ConfidenceTag confidence={soc.confidence} />
          </div>
          {soc.note ? <p className="text-[12px] leading-[1.45] text-muted">{soc.note}</p> : null}
        </section>
      ) : null}

      <EvidenceAccordion
        groups={[
          { label: '제조사', note: memory.vendor?.note, evidence: memory.vendor?.evidence, alternates: memory.vendor?.alternates },
          { label: '용량', note: memory.sizeBytes?.note, evidence: memory.sizeBytes?.evidence, alternates: memory.sizeBytes?.alternates },
          { label: '규격', evidence: memory.type?.evidence },
          { label: 'AP', note: soc?.note, evidence: soc?.evidence, alternates: soc?.alternates },
        ]}
      />
    </div>
  );
}

export function StorageDetail({ report }: { report: HardwareReport }) {
  const { storage } = report;
  const rows: StatRow[] = [];
  if (storage.standard) rows.push({ label: '규격', value: storage.standard.value });
  if (storage.model) rows.push({ label: '모델', value: <span className="mono text-[12.5px] break-all">{storage.model.value}</span> });
  if (storage.controller) rows.push({ label: '컨트롤러', value: storage.controller.value });
  if (storage.nandName) rows.push({ label: 'NAND 이름', value: <span className="mono text-[12px]">{storage.nandName.value}</span> });
  if (storage.firmware) rows.push({ label: '펌웨어', value: <span className="mono text-[12.5px]">{storage.firmware.value}</span> });
  if (storage.serial) rows.push({ label: '시리얼', value: <SerialText value={storage.serial.value} /> });

  return (
    <div className="flex flex-col gap-4">
      <VendorVerdict
        field={storage.vendor}
        role="storage"
        empty={
          report.platform === 'galaxy'
            ? 'UFS 장치 줄(커널 로그의 scsi … Direct-Access)을 찾지 못했습니다.'
            : 'NAND 제조사 키(Controller/Device Characteristics 의 vendor-name)를 찾지 못했습니다.'
        }
      />
      <BigValue value={formatStorage(storage.capacityBytes?.value)} unit={storage.cellType?.value} confidence={storage.capacityBytes?.confidence} />
      {storage.capacityBytes?.note ? <p className="text-[11.5px] leading-[1.5] text-muted">{storage.capacityBytes.note}</p> : null}
      <StatList rows={rows} columns={1} />
      <EvidenceAccordion
        groups={[
          { label: '제조사', note: storage.vendor?.note, evidence: storage.vendor?.evidence, alternates: storage.vendor?.alternates },
          { label: '용량', note: storage.capacityBytes?.note, evidence: storage.capacityBytes?.evidence, alternates: storage.capacityBytes?.alternates },
          { label: '규격', evidence: storage.standard?.evidence },
          { label: '모델', evidence: storage.model?.evidence },
          { label: '셀 방식', evidence: storage.cellType?.evidence },
          { label: '컨트롤러', evidence: storage.controller?.evidence },
          { label: 'NAND 이름', evidence: storage.nandName?.evidence },
          { label: '펌웨어', evidence: storage.firmware?.evidence },
          { label: '시리얼', evidence: storage.serial?.evidence },
        ]}
      />
    </div>
  );
}
