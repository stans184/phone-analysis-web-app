import type { CameraModule } from '../../parsers/types';
import { Icon } from '../common/Icon';
import { CodeChip, ConfidenceTag, EmptyNote, SerialText, StatusBadge } from '../common/ui';
import { VendorLogo } from '../VendorLogo';
import { PartCard } from './PartCard';

export function CameraCard({ cameras, delay }: { cameras: CameraModule[]; delay: number }) {
  const identified = cameras.filter((c) => c.vendor.value.vendorId !== null).length;
  return (
    <PartCard
      area="area-camera"
      tag="P-05"
      code="Camera modules"
      title="카메라"
      icon="camera"
      delay={delay}
      verdict={
        cameras.length ? (
          <StatusBadge tone="neutral" icon="lens">
            모듈 {cameras.length}개 · 제조사 확인 {identified}개
          </StatusBadge>
        ) : null
      }
      evidence={cameras.map((c) => ({
        label: `${c.roleLabel} — ${c.key}`,
        note: c.vendor.note,
        evidence: c.serial.evidence,
        alternates: c.serial.alternates,
      }))}
    >
      {cameras.length ? (
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {cameras.map((c) => (
            <li key={`${c.role}-${c.key}`} data-testid="camera-module" className="flex min-w-0 flex-col gap-2 rounded-xl bg-surface-2 p-3 ring-1 ring-line">
              <p className="flex items-center gap-1.5 text-[13px] font-bold">
                <Icon name="lens" className="size-4 text-ink-2" />
                {c.roleLabel}
              </p>
              <SerialText value={c.serial.value} highlight={3} />
              <div className="flex flex-wrap items-center gap-1.5">
                <VendorLogo vendorId={c.vendor.value.vendorId} label={c.vendor.value.label} size="sm" />
                <span className="text-[12px] text-ink-2">{c.vendor.value.vendorId ? c.vendor.value.label : '미확인'}</span>
                {c.vendor.value.code ? <CodeChip>{c.vendor.value.code}</CodeChip> : null}
                {c.vendor.value.vendorId ? <ConfidenceTag confidence={c.vendor.confidence} /> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyNote>카메라 모듈 시리얼 키를 찾지 못했습니다 (IOService.txt 필요).</EmptyNote>
      )}
      {cameras.length && identified === 0 ? (
        <p className="text-[12px] leading-[1.5] text-muted">
          카메라 모듈 시리얼의 앞 코드와 제조사(소니·LG이노텍 등)를 잇는 대응표는 공개 검증된 자료가 없어, 추측하지 않고
          <b className="font-semibold text-ink-2"> 미확인</b>으로 표시합니다. 시리얼 원문은 근거에서 볼 수 있습니다.
        </p>
      ) : null}
    </PartCard>
  );
}
