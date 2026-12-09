/** 브라우저/기기 기능 감지. 네트워크를 쓰지 않는 순수 동기 검사만 한다. */

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // iPadOS 13+ 는 데스크톱 Safari 로 위장하므로 터치 지점 수로 구분한다.
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

/** tar.gz 스트리밍 해제에 필요한 DecompressionStream('gzip') 지원 여부 (iOS 16.4+) */
export function supportsGzipStream(): boolean {
  if (typeof DecompressionStream === 'undefined') return false;
  try {
    new DecompressionStream('gzip');
    return true;
  } catch {
    return false;
  }
}

/** 폴더 선택(webkitdirectory) — iOS Safari 는 폴더 선택을 지원하지 않는다. */
export function supportsDirectoryInput(): boolean {
  if (typeof document === 'undefined' || isIOS()) return false;
  return 'webkitdirectory' in document.createElement('input');
}

/**
 * iOS 파일 앱은 accept 에 적힌 확장자를 UTI 로 바꾸지 못하면 .tar.gz 같은 파일을 회색으로 막는다.
 * 그래서 iOS 에서는 accept 를 비워 모든 파일을 고를 수 있게 한다.
 */
export function archiveAccept(): string | undefined {
  return isIOS() ? undefined : '.gz,.tgz,.tar,application/gzip,application/x-gzip,application/x-tar';
}

export function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

/** 처음 보여 줄 플랫폼: 안드로이드 브라우저면 Galaxy, 그 밖에는 iPhone */
export function defaultPlatform(): 'iphone' | 'galaxy' {
  return isAndroid() ? 'galaxy' : 'iphone';
}

/** Galaxy bugreport 선택 창: zip 과 텍스트 로그 (iOS 는 위와 같은 이유로 비움) */
export function galaxyAccept(): string | undefined {
  return isIOS() ? undefined : '.zip,.txt,.log,application/zip,application/x-zip-compressed,text/plain';
}
