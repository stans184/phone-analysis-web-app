import { formatMemory } from '../../lib/format';
import type { MemorySection } from '../../parsers/types';
import { ConfidenceTag } from '../common/ui';
import { PartCard } from './PartCard';
import { VendorVerdict } from './VendorVerdict';

export function MemoryCard({ memory, delay }: { memory: MemorySection; delay: number }) {
  const size = formatMemory(memory.sizeBytes?.value);
  return (
    <PartCard
      area="area-memory"
      tag="P-03"
      code="DRAM"
      title="메모리 (DRAM)"
      icon="chip"
      delay={delay}
      evidence={[
        { label: '제조사', note: memory.vendor?.note, evidence: memory.vendor?.evidence, alternates: memory.vendor?.alternates },
        { label: '용량', note: memory.sizeBytes?.note, evidence: memory.sizeBytes?.evidence, alternates: memory.sizeBytes?.alternates },
        { label: '규격', evidence: memory.type?.evidence },
      ]}
    >
      <VendorVerdict field={memory.vendor} role="memory" empty="dram-vendor 키를 찾지 못했습니다 (IODeviceTree.txt 필요)." />
      {size || memory.type ? (
        <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
          {size ? <span className="text-[30px] leading-none font-bold tracking-tight">{size}</span> : null}
          {memory.type ? <span className="mono pb-0.5 text-[13px] text-ink-2">{memory.type.value}</span> : null}
          {memory.sizeBytes ? <ConfidenceTag confidence={memory.sizeBytes.confidence} /> : null}
        </div>
      ) : null}
    </PartCard>
  );
}
