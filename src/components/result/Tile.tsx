import type { CSSProperties } from 'react';
import { CONFIDENCE_LABEL } from '../../lib/format';
import { HEALTH_THRESHOLD, type TileBadge, type TileModel } from '../../lib/tiles';
import { Icon } from '../common/Icon';
import { VendorLogo } from '../VendorLogo';

const CONFIDENCE_CLASS = {
  confirmed: 'border-transparent bg-ink text-bg',
  derived: 'border-line-strong text-ink-2',
  estimated: 'border-dashed border-accent bg-accent-soft text-ink',
} as const;

function Badge({ badge }: { badge: TileBadge }) {
  if (badge.kind === 'status') {
    return (
      <span className={`tile-badge gap-1 font-bold ${badge.tone === 'good' ? 'text-good-ink' : 'text-warning-ink'}`}>
        <Icon name={badge.icon} className="size-[1.15em]" />
        {badge.label}
      </span>
    );
  }
  if (badge.kind === 'confidence') {
    return <span className={`tile-badge rounded-full border px-[0.6em] ${CONFIDENCE_CLASS[badge.confidence]}`}>{CONFIDENCE_LABEL[badge.confidence]}</span>;
  }
  return <span className="tile-badge rounded-full border border-dashed border-line-strong px-[0.6em] text-muted">{badge.label}</span>;
}

function Logos({ tile }: { tile: TileModel }) {
  if (!tile.vendors.length) {
    return (
      <span className="tile-logos text-muted">
        <VendorLogo vendorId={null} label="미확인" />
        {tile.value.includes('미확인') ? null : <span className="tile-logo-note">제조사 미확인</span>}
      </span>
    );
  }
  return (
    <span className="tile-logos">
      {tile.vendors.map((v) => (
        <VendorLogo key={v.vendorId ?? v.label} vendorId={v.vendorId} label={v.label} />
      ))}
    </span>
  );
}

function Head({ tile }: { tile: TileModel }) {
  return (
    <span className="tile-head">
      <Icon name={tile.icon} className="tile-icon size-[1.25em] shrink-0 text-accent" />
      <span className="tile-title">{tile.title}</span>
      {tile.key !== 'battery' ? <Count count={tile.count} where="head" /> : null}
      <Badge badge={tile.badge} />
    </span>
  );
}

/** 한 줄 값의 대략적인 글자 폭 (라틴 1, 한글·전각 1.7) — CSS 가 글자 크기를 고를 때 쓴다 */
export function visualLength(text: string): number {
  let n = 0;
  for (const ch of text) n += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3000-\u9fff]/.test(ch) ? 1.7 : 1;
  return Math.max(6, Math.round(n * 10) / 10);
}

/** ×2 배지: 값 옆에 두되, 좁은 타일에서는 CSS 가 머리 줄 쪽 것으로 바꿔 보여 준다 */
const Count = ({ count, where = 'value' }: { count: number; where?: 'head' | 'value' }) =>
  count > 1 ? (
    <span className={`tile-count tile-count-${where}`} aria-hidden={where === 'head' ? true : undefined} title={`같은 부품 ${count}개 — 대표값 표시, 자세히 보기에서 각각 확인`}>
      ×{count}
    </span>
  ) : null;

export interface TileProps {
  tile: TileModel;
  selected: boolean;
  /** split: 오른쪽 패널을 바꾸는 버튼 · sheet: 바텀시트를 여는 버튼 */
  mode: 'split' | 'sheet';
  onSelect: () => void;
}

export function Tile({ tile, selected, mode, onSelect }: TileProps) {
  const common = {
    type: 'button' as const,
    onClick: onSelect,
    'data-testid': `tile-${tile.key}`,
    'aria-pressed': mode === 'split' ? selected : undefined,
    'aria-haspopup': mode === 'sheet' ? ('dialog' as const) : undefined,
    'aria-controls': mode === 'split' ? 'detail-pane' : undefined,
  };

  if (tile.key === 'battery') {
    const meter = tile.meter;
    const good = meter !== undefined && meter >= HEALTH_THRESHOLD;
    return (
      <button {...common} className="tile tile-battery">
        <span className="tile-inner">
          <Head tile={tile} />
          <span className="battery-body">
            <span className="battery-number" data-testid="tile-battery-value">
              {meter === undefined ? '—' : meter % 1 === 0 ? meter : meter.toFixed(1)}
              {meter !== undefined ? <small>%</small> : null}
            </span>
            <span className="battery-meta">
              <span className="battery-label">
                {tile.heroLabel}
                <Count count={tile.count} />
              </span>
              {tile.sub ? <span className="tile-sub">{tile.sub}</span> : null}
              {tile.vendors.length ? <Logos tile={tile} /> : null}
            </span>
          </span>
          {meter !== undefined ? (
            <span className={`battery-meter ${good ? 'is-good' : 'is-warning'}`} aria-hidden="true">
              <span className="battery-meter-fill" style={{ width: `${Math.max(0, Math.min(100, meter))}%` }} />
              <span className="battery-meter-mark" style={{ left: `${HEALTH_THRESHOLD}%` }} />
            </span>
          ) : null}
          {tile.stats?.length ? (
            <span className="battery-stats">
              {tile.stats.map((st) => (
                <span key={st.label} className="battery-stat">
                  <span className="battery-stat-label">{st.label}</span>
                  <span className="battery-stat-value">
                    {st.value}
                    {st.estimated ? <span className="battery-stat-est">추정</span> : null}
                  </span>
                </span>
              ))}
            </span>
          ) : null}
        </span>
      </button>
    );
  }

  return (
    <button {...common} className={`tile tile-${tile.key}`}>
      <span className="tile-inner">
        <Head tile={tile} />
        <Logos tile={tile} />
        <span className="tile-value-row">
          <span className="tile-value" data-testid={`tile-${tile.key}-value`} style={{ '--chars': visualLength(tile.value), '--chars-row': visualLength(tile.value) + (tile.count > 1 ? 2.5 : 0) } as CSSProperties}>
            {tile.value}
          </span>
          <Count count={tile.count} />
        </span>
        {tile.sub ? <span className="tile-sub">{tile.sub}</span> : null}
      </span>
    </button>
  );
}
