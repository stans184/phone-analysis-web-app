import { formatBytes, formatNumber } from '../../lib/format';
import type { AnalyzeProgress } from '../../worker/pipeline';
import { Icon } from '../common/Icon';
import { Button } from '../common/ui';

export function ProgressPanel({ label, progress, onCancel }: { label: string; progress: AnalyzeProgress | null; onCancel: () => void }) {
  const total = progress?.totalBytes ?? 0;
  const read = progress?.bytesRead ?? 0;
  const analyzing = progress?.phase === 'analyzing';
  const ratio = total > 0 ? Math.min(1, read / total) : 0;
  const percent = Math.floor(ratio * 100);

  return (
    <div className="flex justify-center pt-[6vh] pb-10 sm:pt-[10vh]">
      <section className="part-card rise-in w-full max-w-xl p-6 sm:p-8" aria-labelledby="progress-title" data-testid="progress">
        <p className="mono text-[10.5px] tracking-[0.22em] text-muted uppercase">{analyzing ? 'Building report' : 'Streaming archive'}</p>
        <h1 id="progress-title" className="mt-1.5 text-[24px] font-extrabold tracking-tight">
          {analyzing ? '보고서를 만드는 중' : '필요한 로그만 골라 읽는 중'}
        </h1>
        <p className="mono mt-1 truncate text-[11.5px] text-ink-2" title={label}>
          {label}
        </p>

        <div className="mt-7 flex items-end justify-between">
          <span className="text-[44px] leading-none font-bold tracking-[-0.04em]">
            {analyzing ? '100' : percent}
            <span className="text-[20px] text-ink-2">%</span>
          </span>
          <span className="mono text-[11.5px] text-muted">
            {formatBytes(read)} / {formatBytes(total)}
          </span>
        </div>
        <div
          className="relative mt-3 h-2.5 overflow-hidden rounded-full bg-accent-soft"
          role="progressbar"
          aria-label="분석 진행률"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={analyzing ? 100 : percent}
        >
          <div className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-200" style={{ width: `${analyzing ? 100 : ratio * 100}%` }} />
          <div className="scanline absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent" aria-hidden="true" />
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 text-[12.5px]">
          <div className="rounded-xl bg-surface-2 p-3 ring-1 ring-line">
            <dt className="text-muted">훑어본 항목</dt>
            <dd className="mt-0.5 text-[18px] font-bold">{formatNumber(progress?.entries ?? 0)}</dd>
          </div>
          <div className="rounded-xl bg-surface-2 p-3 ring-1 ring-line">
            <dt className="text-muted">찾은 분석 대상</dt>
            <dd className="mt-0.5 text-[18px] font-bold">{formatNumber(progress?.matched ?? 0)}</dd>
          </div>
        </dl>
        <p className="mono mt-3 h-4 truncate text-[10.5px] text-muted" aria-live="off">
          {progress?.current ?? '준비 중…'}
        </p>

        <div className="mt-6 flex items-center justify-between gap-3">
          <p className="flex items-start gap-2 text-[12px] leading-[1.5] text-muted">
            <Icon name="shield" className="mt-px size-4 shrink-0 text-good-ink" />
            나머지 파일은 읽는 즉시 버립니다.
          </p>
          <Button variant="ghost" icon="x" onClick={onCancel}>
            취소
          </Button>
        </div>
      </section>
    </div>
  );
}

export function ErrorPanel({ label, message, onBack, onGuide }: { label: string; message: string; onBack: () => void; onGuide: () => void }) {
  return (
    <div className="flex justify-center pt-[6vh] pb-10 sm:pt-[10vh]">
      <section className="part-card rise-in w-full max-w-xl p-6 sm:p-8" role="alert" data-testid="error">
        <span className="grid size-12 place-items-center rounded-2xl bg-[var(--critical-track)] text-critical-ink">
          <Icon name="alert" className="size-6" />
        </span>
        <h1 className="mt-4 text-[22px] font-extrabold tracking-tight">분석하지 못했습니다</h1>
        <p className="mono mt-1 truncate text-[11.5px] text-muted" title={label}>
          {label}
        </p>
        <p className="mt-4 text-[14.5px] leading-[1.6] text-ink-2">{message}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="primary" icon="refresh" onClick={onBack}>
            다른 파일 선택
          </Button>
          <Button variant="ghost" icon="help" onClick={onGuide}>
            로그 추출 방법
          </Button>
        </div>
      </section>
    </div>
  );
}
