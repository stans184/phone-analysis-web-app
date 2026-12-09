import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

/** 네이티브 <dialog> 모달: 포커스 가두기·Esc 닫기를 브라우저가 처리한다. */
export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby={titleId}
      className="m-auto max-h-[min(88dvh,820px)] w-[min(680px,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line-strong bg-surface p-0 text-ink shadow-2xl"
    >
      <div className="flex max-h-[min(88dvh,820px)] flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 pt-4 pb-3">
          <div>
            {eyebrow ? <p className="mono text-[10px] tracking-[0.18em] text-muted uppercase">{eyebrow}</p> : null}
            <h2 id={titleId} className="mt-0.5 text-lg font-bold tracking-tight">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="-mr-1.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-ink-2 hover:bg-surface-2"
          >
            <Icon name="x" className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer ? <footer className="border-t border-line px-5 py-3">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
