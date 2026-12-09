import { formatBytes, formatNumber } from '../../lib/format';
import { baseName, SOURCE_KIND_LABEL } from '../../parsers/fileClassifier';
import type { HardwareReport, SourceFileInfo } from '../../parsers/types';
import { Icon, type IconName } from '../common/Icon';
import { PartCard } from './PartCard';

const STATUS: Record<SourceFileInfo['status'], { icon: IconName; label: string; className: string }> = {
  parsed: { icon: 'check', label: '분석', className: 'text-good-ink' },
  partial: { icon: 'alert', label: '일부', className: 'text-warning-ink' },
  error: { icon: 'x', label: '오류', className: 'text-critical-ink' },
  ignored: { icon: 'x', label: '중복 제외', className: 'text-muted' },
};

export function SourcesCard({ report, delay }: { report: HardwareReport; delay: number }) {
  const generated = new Date(report.generatedAt);
  return (
    <PartCard area="area-sources" tag="LOG" code="Sources" title="분석한 파일" icon="list" delay={delay}>
      {report.sources.length ? (
        <ul className="-mx-1 divide-y divide-line">
          {report.sources.map((s) => {
            const st = STATUS[s.status];
            return (
              <li key={s.path} className="flex items-start gap-2.5 px-1 py-2" title={s.message ? `${s.path}\n${s.message}` : s.path}>
                <span className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold ${st.className}`}>
                  <Icon name={st.icon} className="size-3.5" />
                  <span className="sr-only">{st.label}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="mono truncate text-[11.5px] text-ink">{baseName(s.path)}</p>
                  <p className="text-[11px] text-muted">
                    {SOURCE_KIND_LABEL[s.kind]} · {formatBytes(s.size)} · 값 {formatNumber(s.hits)}개
                    {s.status !== 'parsed' ? ` · ${st.label}` : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[13px] text-muted">분석한 파일이 없습니다.</p>
      )}
      <div className="mt-auto flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-[12px] leading-[1.5] text-ink-2 ring-1 ring-line">
        <Icon name="shield" className="mt-px size-4 shrink-0 text-good-ink" />
        <p>
          파일은 이 브라우저 안에서만 읽었고 어디에도 보내지 않았습니다. 분석 시각{' '}
          <time dateTime={report.generatedAt}>{generated.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</time>
        </p>
      </div>
    </PartCard>
  );
}
