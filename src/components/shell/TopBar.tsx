import { usePwaStatus } from '../../hooks/usePwaStatus';
import type { Theme } from '../../hooks/useTheme';
import { Icon } from '../common/Icon';

export function OfflineBadge() {
  const pwa = usePwaStatus();
  const ready = pwa.offlineReady;
  const text = ready ? '오프라인 준비됨' : pwa.supported && !pwa.error ? '오프라인 준비 중' : '로컬 전용';
  const short = ready ? '오프라인' : pwa.supported && !pwa.error ? '준비 중' : '로컬';
  const hint = ready
    ? '앱 전체가 기기에 저장되어 비행기 모드에서도 열립니다. 분석 중 네트워크를 쓰지 않습니다.'
    : '분석은 이 브라우저 안에서만 이뤄지며 네트워크로 아무것도 보내지 않습니다.';
  return (
    <span
      title={hint}
      data-testid="offline-badge"
      data-ready={ready}
      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-2.5 text-[11.5px] font-semibold text-ink-2 ring-1 ring-line-strong"
    >
      <span className={`size-1.5 rounded-full ${ready ? 'bg-good' : 'animate-pulse bg-muted'}`} aria-hidden="true" />
      <Icon name={ready ? 'plane' : 'lock'} className="size-3.5" />
      <span className="hidden whitespace-nowrap min-[480px]:inline">{text}</span>
      <span className="whitespace-nowrap min-[480px]:hidden" aria-hidden="true">
        {short}
      </span>
      <span className="sr-only min-[480px]:hidden">{text}</span>
    </span>
  );
}

function IconButton({ icon, label, onClick }: { icon: 'sun' | 'moon' | 'help'; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex size-10 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
    >
      <Icon name={icon} className="size-[19px]" />
    </button>
  );
}

export function TopBar({ theme, onToggleTheme, onHelp, onHome }: { theme: Theme; onToggleTheme: () => void; onHelp: () => void; onHome: () => void }) {
  return (
    <header className="safe-x relative top-0 z-20 border-b sm:sticky border-line bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between gap-3">
        <button type="button" onClick={onHome} className="group flex min-w-0 items-center gap-2.5 rounded-lg text-left" aria-label="처음 화면으로">
          <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-ink text-bg">
            <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden="true">
              <rect x="7" y="3" width="10" height="18" rx="2.6" fill="none" stroke="currentColor" strokeWidth="1.9" />
              <circle cx="12" cy="12" r="2.6" fill="var(--accent)" />
            </svg>
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[15px] font-extrabold tracking-tight">HW 인스펙터</span>
            <span className="mono hidden text-[9.5px] tracking-[0.18em] text-muted uppercase min-[420px]:block">iPhone parts · on-device</span>
          </span>
        </button>
        <div className="flex items-center gap-1">
          <OfflineBadge />
          <IconButton icon={theme === 'dark' ? 'sun' : 'moon'} label={theme === 'dark' ? '라이트 모드로' : '다크 모드로'} onClick={onToggleTheme} />
          <IconButton icon="help" label="로그 추출 방법" onClick={onHelp} />
        </div>
      </div>
    </header>
  );
}
