import { baseName } from '../../parsers/common/paths';
import type { Alternate, Evidence } from '../../parsers/common/types';
import { Icon } from '../common/Icon';
import { useMask } from '../common/mask';

export interface EvidenceGroup {
  label: string;
  evidence?: Evidence[];
  alternates?: Alternate[];
  note?: string;
}

/** 근거 원문 아코디언. 원문 줄에도 마스킹을 적용한다. */
export function EvidenceAccordion({ groups }: { groups: EvidenceGroup[] }) {
  const mask = useMask();
  const visible = groups.filter((g) => g.evidence?.length || g.alternates?.length || g.note);
  const lineCount = visible.reduce(
    (n, g) => n + (g.evidence?.length ?? 0) + (g.alternates?.reduce((m, a) => m + a.evidence.length, 0) ?? 0),
    0,
  );
  if (!visible.length) {
    return <p className="text-[12px] text-muted">이 항목의 근거 원문이 없습니다.</p>;
  }

  return (
    <details className="evidence group/ev">
      <summary className="flex min-h-9 items-center gap-1.5 rounded-lg text-[12.5px] font-semibold text-ink-2 hover:text-ink">
        <Icon name="chevron" className="chevron size-3.5 transition-transform duration-150" />
        근거 원문 보기
        <span className="mono text-[10.5px] font-normal text-muted">{lineCount}줄</span>
      </summary>
      <div className="mt-2 max-h-48 overflow-y-auto overscroll-contain rounded-xl bg-code p-3 ring-1 ring-line">
        <ul className="space-y-3">
          {visible.map((g) => (
            <li key={g.label}>
              <p className="text-[11px] font-semibold tracking-wide text-ink-2">{g.label}</p>
              {g.note ? <p className="mt-0.5 text-[11.5px] leading-4 text-muted">{mask.text(g.note)}</p> : null}
              {g.evidence?.map((e, i) => <EvidenceLine key={i} e={e} />)}
              {g.alternates?.map((a) => (
                <div key={a.value} className="mt-1 border-l-2 border-dashed border-line-strong pl-2">
                  <p className="text-[11px] text-muted">다른 기록: {mask.value(a.value)}</p>
                  {a.evidence.map((e, i) => (
                    <EvidenceLine key={i} e={e} />
                  ))}
                </div>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

function EvidenceLine({ e }: { e: Evidence }) {
  const mask = useMask();
  return (
    <div className="mt-1">
      <p className="mono truncate text-[10px] text-muted" title={e.file}>
        {baseName(e.file)}
        {e.line !== null ? `:${e.line}` : ''}
        {e.context ? ` · ${mask.text(e.context)}` : ''}
      </p>
      <pre className="mono text-[11px] leading-[1.55] break-all whitespace-pre-wrap text-ink">{mask.text(e.text)}</pre>
    </div>
  );
}
