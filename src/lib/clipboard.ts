/**
 * 클립보드 복사. navigator.clipboard 가 막히면(비보안 컨텍스트, 권한 거부, 구형 Safari)
 * 숨긴 textarea + execCommand('copy') 로 다시 시도하고, 그것도 실패하면 'failed' 를 돌려줘
 * 호출한 쪽이 직접 복사할 수 있는 창을 띄우게 한다.
 */
export type CopyResult = 'clipboard' | 'execCommand' | 'failed';

export async function copyText(text: string): Promise<CopyResult> {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return 'clipboard';
    }
  } catch {
    // 아래 대체 경로로 진행
  }
  return legacyCopy(text) ? 'execCommand' : 'failed';
}

function legacyCopy(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  // readonly: iOS 에서 키보드가 올라오지 않게, 16px: iOS 확대 방지
  textarea.setAttribute('readonly', '');
  textarea.setAttribute('aria-hidden', 'true');
  Object.assign(textarea.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '1px',
    height: '1px',
    padding: '0',
    border: '0',
    opacity: '0',
    fontSize: '16px',
  });
  document.body.appendChild(textarea);

  const selection = document.getSelection();
  const previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const active = document.activeElement as HTMLElement | null;

  let ok = false;
  try {
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    textarea.remove();
    if (previous && selection) {
      selection.removeAllRanges();
      selection.addRange(previous);
    }
    active?.focus?.({ preventScroll: true });
  }
  return ok;
}
