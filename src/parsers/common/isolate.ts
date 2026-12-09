/**
 * 추출기 하나가 예상하지 못한 입력으로 예외를 던져도 보고서 전체가 실패하지 않게 감싼다.
 * 실패한 항목은 비워 두고(화면에는 미확인) 경고 한 줄만 남긴다. 예외 메시지에는 원문이 섞일 수 있어 싣지 않는다.
 */
export function isolate<T>(warnings: string[], label: string, run: () => T, fallback: T): T {
  try {
    return run();
  } catch {
    warnings.push(`${label} 분석 중 예상하지 못한 형식을 만나 이 항목을 건너뛰었습니다.`);
    return fallback;
  }
}
