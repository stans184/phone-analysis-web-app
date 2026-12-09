import type { HeaderModel } from '../../lib/tiles';
import { Icon, type IconName } from '../common/Icon';

function HeaderButton({
  icon,
  label,
  text,
  onClick,
  testId,
  pressed,
  role,
  badge,
}: {
  icon: IconName;
  label: string;
  text: string;
  onClick: () => void;
  testId: string;
  pressed?: boolean;
  role?: 'switch';
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      role={role}
      aria-checked={role === 'switch' ? pressed : undefined}
      aria-pressed={role === undefined && pressed !== undefined ? pressed : undefined}
      data-testid={testId}
      className={`hdr-btn ${pressed ? 'is-on' : ''}`}
    >
      <Icon name={icon} className="size-[19px] shrink-0" />
      <span className="hdr-btn-text">{text}</span>
      {badge ? (
        <span className="hdr-btn-badge" aria-hidden="true">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

/** 결과 화면 머리글 (44–52px): 홈 · 기기 이름 · OS · [가림][복사][새 분석][정보] */
export function ResultHeader({
  header,
  demo,
  masked,
  infoActive,
  warnings,
  onHome,
  onToggleMask,
  onCopy,
  onNew,
  onInfo,
}: {
  header: HeaderModel;
  demo: boolean;
  masked: boolean;
  infoActive: boolean;
  warnings: number;
  onHome: () => void;
  onToggleMask: () => void;
  onCopy: () => void;
  onNew: () => void;
  onInfo: () => void;
}) {
  return (
    <header className="result-header">
      <button type="button" onClick={onHome} className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-ink text-bg" aria-label="처음 화면으로">
        <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
          <rect x="7" y="3" width="10" height="18" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.9" />
          <circle cx="12" cy="12" r="2.6" fill="var(--accent)" />
        </svg>
      </button>
      <div className="min-w-0 flex-1 leading-tight">
        <h1 className="result-title" data-testid="model-name" title={header.title}>
          {header.title}
        </h1>
        <p className="result-subtitle">
          {demo ? <span className="demo-chip">데모</span> : null}
          <span className="truncate">
            {header.os ?? '시스템 정보 없음'}
            {header.code ? <span className="result-code"> · {header.code}</span> : null}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <HeaderButton
          icon={masked ? 'eyeOff' : 'eye'}
          label={masked ? '시리얼 가림 켜짐 — 눌러서 원문 보기' : '시리얼 가림 꺼짐 — 눌러서 가리기'}
          text="가림"
          role="switch"
          pressed={masked}
          onClick={onToggleMask}
          testId="mask-switch"
        />
        <HeaderButton icon="copy" label="요약 복사 (시리얼은 항상 가림)" text="복사" onClick={onCopy} testId="copy" />
        <HeaderButton icon="refresh" label="새 파일 분석" text="새 분석" onClick={onNew} testId="new" />
        <HeaderButton
          icon="info"
          label={warnings ? `기기 정보 · 분석 기록 (경고 ${warnings}건)` : '기기 정보 · 분석 기록'}
          text="정보"
          onClick={onInfo}
          testId="info"
          pressed={infoActive}
          badge={warnings}
        />
      </div>
    </header>
  );
}
