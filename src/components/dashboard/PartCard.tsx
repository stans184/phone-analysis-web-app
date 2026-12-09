import type { ReactNode } from 'react';
import { Icon, type IconName } from '../common/Icon';
import { EvidenceAccordion, type EvidenceGroup } from '../evidence/EvidenceAccordion';

/** 부품 꼬리표 모양 카드: 태그 번호 · 제목 · 본문 · 절취선 아래 근거 원문 */
export function PartCard({
  area,
  tag,
  code,
  title,
  icon,
  verdict,
  children,
  evidence,
  delay = 0,
}: {
  area: string;
  tag: string;
  code: string;
  title: string;
  icon: IconName;
  verdict?: ReactNode;
  children: ReactNode;
  evidence?: EvidenceGroup[];
  delay?: number;
}) {
  return (
    <section className={`part-card rise-in ${area}`} style={{ animationDelay: `${delay}ms` }} aria-labelledby={`${area}-title`}>
      <header className="px-5 pt-4 pr-10">
        <p className="mono text-[10px] tracking-[0.2em] text-muted uppercase">
          {tag} <span className="text-line-strong">/</span> {code}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id={`${area}-title`} className="flex items-center gap-2 text-[16px] font-bold tracking-tight">
            <Icon name={icon} className="size-[18px] text-accent" />
            {title}
          </h2>
          {verdict}
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-4">{children}</div>
      {evidence ? (
        <>
          <div className="perforation mx-5" aria-hidden="true" />
          <div className="px-5 py-2.5">
            <EvidenceAccordion groups={evidence} />
          </div>
        </>
      ) : null}
    </section>
  );
}
