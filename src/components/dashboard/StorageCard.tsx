import { formatStorage } from '../../lib/format';
import type { StorageSection } from '../../parsers/types';
import { ConfidenceTag, SerialText, StatList, type StatRow } from '../common/ui';
import { PartCard } from './PartCard';
import { VendorVerdict } from './VendorVerdict';

export function StorageCard({ storage, delay }: { storage: StorageSection; delay: number }) {
  const capacity = formatStorage(storage.capacityBytes?.value);
  const rows: StatRow[] = [];
  if (storage.model) rows.push({ label: '모델', value: <span className="mono text-[12.5px]">{storage.model.value}</span> });
  if (storage.controller) rows.push({ label: '컨트롤러', value: storage.controller.value });
  if (storage.nandName) rows.push({ label: 'NAND 이름', value: <span className="mono text-[12px]">{storage.nandName.value}</span> });
  if (storage.firmware) rows.push({ label: '펌웨어', value: <span className="mono text-[12.5px]">{storage.firmware.value}</span> });
  if (storage.serial) rows.push({ label: '시리얼', value: <SerialText value={storage.serial.value} /> });

  return (
    <PartCard
      area="area-storage"
      tag="P-04"
      code="NAND flash"
      title="스토리지 (NAND)"
      icon="storage"
      delay={delay}
      evidence={[
        { label: 'NAND 제조사', note: storage.vendor?.note, evidence: storage.vendor?.evidence, alternates: storage.vendor?.alternates },
        { label: '용량', note: storage.capacityBytes?.note, evidence: storage.capacityBytes?.evidence, alternates: storage.capacityBytes?.alternates },
        { label: '모델', evidence: storage.model?.evidence },
        { label: '셀 방식', evidence: storage.cellType?.evidence },
        { label: '컨트롤러', evidence: storage.controller?.evidence },
        { label: 'NAND 이름', evidence: storage.nandName?.evidence },
        { label: '펌웨어', evidence: storage.firmware?.evidence },
        { label: '시리얼', evidence: storage.serial?.evidence },
      ]}
    >
      <VendorVerdict
        field={storage.vendor}
        role="storage"
        empty="NAND 제조사 키(Controller/Device Characteristics 의 vendor-name)를 찾지 못했습니다."
      />
      {capacity || storage.cellType ? (
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          {capacity ? <span className="text-[30px] leading-none font-bold tracking-tight">{capacity}</span> : null}
          {storage.cellType ? <span className="mono pb-0.5 text-[13px] text-ink-2">{storage.cellType.value}</span> : null}
          {storage.capacityBytes ? <ConfidenceTag confidence={storage.capacityBytes.confidence} /> : null}
        </div>
      ) : null}
      <StatList rows={rows} columns={1} />
    </PartCard>
  );
}
