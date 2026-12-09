import type { ReactNode } from 'react';
import { CONFIDENCE_LABEL } from '../../lib/format';
import type { Alternate, Confidence } from '../../parsers/common/types';
import { Icon, type IconName } from './Icon';
import { useMask } from './mask';

const CONFIDENCE_STYLE: Record<Confidence, string> = {
  confirmed: 'border-transparent bg-ink text-bg',
  derived: 'border-line-strong text-ink-2',
  estimated: 'border-dashed border-accent bg-accent-soft text-ink',
};

const CONFIDENCE_HINT: Record<Confidence, string> = {
  confirmed: '로그에 값이 그대로 적혀 있습니다',
  derived: '로그 값으로 계산하거나 단위를 바꾼 값입니다',
  estimated: '코드표(접두 코드 등)로 추정한 값입니다',
};

export function ConfidenceTag({ confidence }: { confidence: Confidence }) {
  return (
    <span
      title={CONFIDENCE_HINT[confidence]}
      className={`inline-flex items-center rounded-full border px-2 py-px text-[11px] font-medium leading-5 ${CONFIDENCE_STYLE[confidence]}`}
    >
      {CONFIDENCE_LABEL[confidence]}
    </span>
  );
}

export function CodeChip({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} className="mono inline-flex items-center rounded-md bg-surface-2 px-1.5 py-px text-[11px] leading-5 text-ink-2 ring-1 ring-line">
      {children}
    </span>
  );
}

/** 시리얼 표시. 마스킹 상태를 따르며, 제조사 판별에 쓴 앞 코드를 강조할 수 있다. */
export function SerialText({ value, highlight = 0, className = '' }: { value: string; highlight?: number; className?: string }) {
  const mask = useMask();
  const shown = mask.value(value);
  const head = highlight > 0 ? shown.slice(0, highlight) : '';
  const rest = highlight > 0 ? shown.slice(highlight) : shown;
  return (
    <span className={`mono break-all text-[12.5px] leading-5 text-ink ${className}`} data-sensitive={mask.enabled ? 'masked' : 'shown'}>
      {head ? <mark className="rounded-[3px] bg-accent-soft px-0.5 text-ink underline decoration-accent decoration-2 underline-offset-2">{head}</mark> : null}
      {rest}
    </span>
  );
}

export function Alternates({ items, unit = '' }: { items?: Alternate[]; unit?: string }) {
  const mask = useMask();
  if (!items?.length) return null;
  return (
    <span className="text-[11px] text-muted" title="다른 로그 파일에서 다르게 기록된 값">
      다른 기록: {items.map((a) => `${mask.value(a.value)}${unit}`).join(', ')}
    </span>
  );
}

export interface StatRow {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  hint?: string;
}

/** 라벨-값 목록. 숫자 열이 아니므로 비례 숫자 폭을 그대로 쓴다. */
export function StatList({ rows, columns = 2 }: { rows: StatRow[]; columns?: 1 | 2 }) {
  if (!rows.length) return null;
  return (
    <dl className={`grid gap-x-5 gap-y-3 ${columns === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
      {rows.map((r) => (
        <div key={r.label} className="min-w-0" title={r.hint}>
          <dt className="text-[11.5px] leading-4 text-muted">{r.label}</dt>
          <dd className="mt-0.5 text-[15px] font-semibold leading-6 text-ink">{r.value}</dd>
          {r.sub ? <dd className="leading-4">{r.sub}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

export type StatusTone = 'good' | 'warning' | 'critical' | 'neutral';

const TONE_STYLE: Record<StatusTone, string> = {
  good: 'text-good-ink',
  warning: 'text-warning-ink',
  critical: 'text-critical-ink',
  neutral: 'text-muted',
};
const TONE_DOT: Record<StatusTone, string> = {
  good: 'bg-good',
  warning: 'bg-warning',
  critical: 'bg-critical',
  neutral: 'bg-muted',
};

/** 상태 배지: 색만으로 뜻을 전하지 않도록 항상 아이콘 + 글자를 함께 쓴다. */
export function StatusBadge({ tone, icon, children }: { tone: StatusTone; icon: IconName; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold ${TONE_STYLE[tone]}`}>
      <span className={`size-1.5 rounded-full ${TONE_DOT[tone]}`} aria-hidden="true" />
      <Icon name={icon} className="size-4" />
      {children}
    </span>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-[13px] leading-5 text-muted">{children}</p>;
}

export function Button({
  children,
  icon,
  onClick,
  variant = 'ghost',
  pressed,
  className = '',
  label,
  type = 'button',
}: {
  children?: ReactNode;
  icon?: IconName;
  onClick?: () => void;
  variant?: 'primary' | 'ghost' | 'quiet';
  pressed?: boolean;
  className?: string;
  label?: string;
  type?: 'button' | 'submit';
}) {
  const styles = {
    primary: 'bg-accent text-accent-ink hover:brightness-110 active:brightness-95',
    ghost: 'bg-surface text-ink ring-1 ring-line-strong hover:bg-surface-2',
    quiet: 'text-ink-2 hover:bg-surface-2 hover:text-ink',
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-[13.5px] font-semibold transition-[background-color,filter,color] duration-150 select-none ${styles} ${className}`}
    >
      {icon ? <Icon name={icon} className="size-[18px] shrink-0" /> : null}
      {children}
    </button>
  );
}
