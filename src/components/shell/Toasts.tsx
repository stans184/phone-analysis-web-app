import type { ReactNode } from 'react';
import { Icon, type IconName } from '../common/Icon';

export interface ToastItem {
  id: number;
  icon: IconName;
  message: ReactNode;
  actions?: { label: string; onClick: () => void; primary?: boolean }[];
}

/** 화면 아래 토스트. 스크린리더에는 polite 로 읽힌다. */
export function Toasts({ items, onDismiss }: { items: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
      role="status"
      aria-live="polite"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className="rise-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink py-2.5 pr-2 pl-3.5 text-[13.5px] text-bg shadow-2xl"
        >
          <Icon name={t.icon} className="size-[18px] shrink-0" />
          <div className="min-w-0 flex-1 leading-snug">{t.message}</div>
          {t.actions?.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.onClick}
              className={`min-h-9 shrink-0 rounded-xl px-3 text-[13px] font-semibold ${a.primary ? 'bg-accent text-accent-ink' : 'text-bg/80 hover:text-bg'}`}
            >
              {a.label}
            </button>
          ))}
          {!t.actions?.length ? (
            <button type="button" onClick={() => onDismiss(t.id)} aria-label="알림 닫기" className="grid size-9 shrink-0 place-items-center rounded-xl text-bg/70 hover:text-bg">
              <Icon name="x" className="size-4" />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
