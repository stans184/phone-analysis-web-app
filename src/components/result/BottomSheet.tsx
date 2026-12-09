import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon, type IconName } from '../common/Icon';

/**
 * 바텀시트 (<dialog> 모달): 닫기 버튼 · 배경 탭 · Esc 로 닫힌다.
 * 화면이 넓어져 분할 보기로 바뀌면 부모가 open=false 로 내리는데, 이때 생기는 close 이벤트는
 * 사용자가 닫은 것이 아니므로 onClose 를 부르지 않는다 (선택 상태 유지).
 */
export function BottomSheet({
  open,
  onClose,
  title,
  eyebrow,
  icon,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow: string;
  icon: IconName;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const programmatic = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) {
      programmatic.current = true;
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      data-testid="detail-sheet"
      aria-labelledby={titleId}
      onClose={() => {
        if (programmatic.current) programmatic.current = false;
        else onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <header className="flex items-center justify-between gap-3 px-5 pt-1 pb-2.5">
        <div className="min-w-0">
          <p className="mono text-[9.5px] tracking-[0.2em] text-muted uppercase">{eyebrow}</p>
          <h2 id={titleId} className="mt-0.5 flex items-center gap-2 text-[17px] font-bold tracking-tight">
            <Icon name={icon} className="size-[18px] text-accent" />
            <span className="truncate">{title}</span>
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          data-testid="sheet-close"
          className="-mr-1.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface-2"
        >
          <Icon name="x" className="size-5" />
        </button>
      </header>
      <div className="sheet-scroll">{open ? children : null}</div>
    </dialog>
  );
}
