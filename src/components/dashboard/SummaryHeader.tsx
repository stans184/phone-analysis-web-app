import { formatMemory, formatStorage } from '../../lib/format';
import type { HardwareReport } from '../../parsers/types';
import { Icon } from '../common/Icon';
import { Button, CodeChip, ConfidenceTag, SerialText } from '../common/ui';

export function SummaryHeader({
  report,
  masked,
  onToggleMask,
  onCopy,
  onNew,
}: {
  report: HardwareReport;
  masked: boolean;
  onToggleMask: () => void;
  onCopy: () => void;
  onNew: () => void;
}) {
  const { device, memory, storage } = report;
  const capacity = formatStorage(device.capacityBytes?.value ?? storage.capacityBytes?.value);
  const ram = formatMemory(memory.sizeBytes?.value);
  const os = device.osVersion ? `iOS ${device.osVersion.value}` : device.osBuild ? 'iOS' : null;

  return (
    <section className="rise-in relative pt-2" aria-label="기기 요약">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="mono flex flex-wrap items-center gap-x-2 text-[10.5px] tracking-[0.2em] text-muted uppercase">
            <span>Inspection report</span>
            {report.demo ? (
              <span className="rounded-full bg-accent px-2 py-px tracking-[0.12em] text-accent-ink normal-case">데모 데이터</span>
            ) : null}
          </p>
          <h1 className="mt-1.5 text-[34px] leading-[1.02] font-extrabold tracking-[-0.035em] sm:text-[44px]" data-testid="model-name">
            {device.marketingName?.value ?? device.identifier?.value ?? '모델 미확인'}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-ink-2">
            {device.identifier ? <CodeChip title="모델 식별자">{device.identifier.value}</CodeChip> : null}
            {device.hardwareModel ? <CodeChip title="보드 ID">{device.hardwareModel.value}</CodeChip> : null}
            {os ? (
              <span className="font-semibold text-ink">
                {os}
                {device.osBuild ? <span className="mono ml-1 text-[12px] font-normal text-ink-2">({device.osBuild.value})</span> : null}
              </span>
            ) : null}
            {capacity ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-ink">{capacity}</span>
                {device.capacityBytes ? <ConfidenceTag confidence={device.capacityBytes.confidence} /> : null}
              </span>
            ) : null}
            {ram ? <span>RAM {ram}</span> : null}
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px] text-muted">
            {device.serial ? (
              <span className="inline-flex items-baseline gap-1.5">
                기기 시리얼 <SerialText value={device.serial.value} />
              </span>
            ) : null}
            <span className="mono inline-block max-w-full truncate text-[11px]" title={report.inputLabel}>
              {report.inputLabel}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
          <MaskSwitch masked={masked} onToggle={onToggleMask} />
          <Button variant="ghost" icon="copy" onClick={onCopy}>
            요약 복사
          </Button>
          <Button variant="primary" icon="refresh" onClick={onNew}>
            새 파일 분석
          </Button>
        </div>
      </div>

      {report.warnings.length ? (
        <ul className="mt-5 flex flex-col gap-1.5 rounded-xl border border-dashed border-line-strong bg-surface/60 px-3.5 py-2.5" aria-label="분석 경고">
          {report.warnings.map((w) => (
            <li key={w} className="flex items-start gap-2 text-[12.5px] leading-[1.5] text-ink-2">
              <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-warning-ink" />
              {w}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

/** 시리얼 가림 스위치: 이름은 고정, 켜짐/꺼짐은 aria-checked 와 손잡이 위치로 알린다. */
function MaskSwitch({ masked, onToggle }: { masked: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={masked}
      onClick={onToggle}
      title={masked ? '시리얼이 가려져 있습니다. 눌러서 원문 보기' : '시리얼 원문이 보입니다. 눌러서 가리기'}
      className="col-span-2 inline-flex min-h-10 items-center justify-between gap-3 rounded-xl bg-surface px-3.5 text-[13.5px] font-semibold text-ink ring-1 ring-line-strong transition-colors select-none hover:bg-surface-2"
    >
      <span className="inline-flex items-center gap-2">
        <Icon name={masked ? 'eyeOff' : 'eye'} className="size-[18px]" />
        시리얼 가림
      </span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors ${masked ? 'bg-ink' : 'bg-line-strong'}`}
      >
        <span
          className={`absolute size-[18px] rounded-full bg-bg shadow transition-transform duration-150 ${masked ? 'translate-x-[18px]' : 'translate-x-[2px]'}`}
        />
      </span>
    </button>
  );
}
