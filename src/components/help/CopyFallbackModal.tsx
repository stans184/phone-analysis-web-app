import { useEffect, useRef } from 'react';
import { Modal } from '../common/Modal';

/** 클립보드 접근이 모두 막혔을 때: 선택된 텍스트 상자를 보여 주고 직접 복사하게 한다. */
export function CopyFallbackModal({ text, onClose }: { text: string | null; onClose: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (text === null) return;
    const t = window.setTimeout(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(0, text.length);
    }, 50);
    return () => window.clearTimeout(t);
  }, [text]);

  return (
    <Modal open={text !== null} onClose={onClose} eyebrow="Copy manually" title="직접 복사해 주세요">
      <p className="text-[13.5px] leading-[1.6] text-ink-2">
        이 브라우저에서 클립보드에 바로 쓸 수 없었습니다. 아래 내용이 선택되어 있으니 <b className="text-ink">⌘C / Ctrl+C</b> 를 누르거나,
        아이폰에서는 길게 눌러 <b className="text-ink">복사</b>를 고르세요. 시리얼은 가려진 상태입니다.
      </p>
      <textarea
        ref={ref}
        readOnly
        value={text ?? ''}
        rows={14}
        onFocus={(e) => e.currentTarget.select()}
        className="mono mt-3 w-full resize-none rounded-xl bg-code p-3 text-[16px] leading-[1.5] text-ink ring-1 ring-line-strong sm:text-[12px]"
        aria-label="분석 요약"
      />
    </Modal>
  );
}
