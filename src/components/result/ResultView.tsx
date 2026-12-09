import { useMemo, useState } from 'react';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import type { Theme } from '../../hooks/useTheme';
import { buildHeader, buildTiles, type DetailKey } from '../../lib/tiles';
import type { HardwareReport } from '../../parsers/common/types';
import { Icon } from '../common/Icon';
import { DetailView, detailMeta } from '../detail/DetailView';
import { BottomSheet } from './BottomSheet';
import { ResultHeader } from './ResultHeader';
import { Tile } from './Tile';

/** 폭 600px 이상(펼친 폴더블 · 태블릿 · PC)은 왼쪽 요약 + 오른쪽 상세, 그 아래는 바텀시트 */
export const SPLIT_QUERY = '(min-width: 600px)';

export interface ResultViewProps {
  report: HardwareReport;
  masked: boolean;
  theme: Theme;
  onToggleMask: () => void;
  onToggleTheme: () => void;
  onCopy: () => void;
  onNew: () => void;
  onGuide: () => void;
}

/**
 * 한 화면(100dvh) 결과 보기. 선택 상태(selected)는 화면 모드와 따로 두어,
 * 회전·접기/펼치기로 분할 ↔ 시트가 바뀌어도 보던 상세가 그대로 이어진다.
 */
export function ResultView({ report, masked, theme, onToggleMask, onToggleTheme, onCopy, onNew, onGuide }: ResultViewProps) {
  const split = useMediaQuery(SPLIT_QUERY);
  const [selected, setSelected] = useState<DetailKey | null>(null);
  const tiles = useMemo(() => buildTiles(report), [report]);
  const header = useMemo(() => buildHeader(report), [report]);

  const shown: DetailKey | null = selected ?? (split ? 'battery' : null);
  const meta = shown ? detailMeta(shown, report) : null;
  const detail = shown ? <DetailView detail={shown} report={report} theme={theme} onToggleTheme={onToggleTheme} onGuide={onGuide} /> : null;

  return (
    <div className="result-shell" data-testid="dashboard" data-layout={split ? 'split' : 'sheet'}>
      <ResultHeader
        header={header}
        demo={report.demo}
        masked={masked}
        infoActive={shown === 'info'}
        warnings={report.warnings.length}
        onHome={onNew}
        onToggleMask={onToggleMask}
        onCopy={onCopy}
        onNew={onNew}
        onInfo={() => setSelected((s) => (split && s === 'info' ? null : 'info'))}
      />
      <div className="result-body">
        <section className="tiles" aria-label="부품 요약">
          {tiles.map((t) => (
            <Tile key={t.key} tile={t} mode={split ? 'split' : 'sheet'} selected={shown === t.key} onSelect={() => setSelected(t.key)} />
          ))}
        </section>

        {split && meta ? (
          <section id="detail-pane" className="detail-pane" aria-labelledby="detail-pane-title" data-testid="detail-pane">
            <header className="detail-pane-head">
              <p className="mono text-[9.5px] tracking-[0.2em] text-muted uppercase">
                {meta.code} <span className="text-line-strong">/</span> {meta.en}
              </p>
              <h2 id="detail-pane-title" className="mt-0.5 flex items-center gap-2 text-[17px] font-bold tracking-tight">
                <Icon name={meta.icon} className="size-[18px] text-accent" />
                {meta.title}
              </h2>
            </header>
            <div className="detail-scroll" key={shown}>
              {detail}
            </div>
          </section>
        ) : null}
      </div>

      {!split ? (
        <BottomSheet
          open={shown !== null}
          onClose={() => setSelected(null)}
          title={meta?.title ?? ''}
          eyebrow={meta ? `${meta.code} / ${meta.en}` : ''}
          icon={meta?.icon ?? 'info'}
        >
          {detail}
        </BottomSheet>
      ) : null}
    </div>
  );
}
