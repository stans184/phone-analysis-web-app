/**
 * 로그 원문을 보관하기 전에 지우는 네트워크 식별자.
 * MAC 주소 · BSSID 형태(aa:bb:cc:dd:ee:ff, aa-bb-…)는 제조사 구분용 앞 3바이트(OUI)만 남기고 가린다.
 * 스캐너가 근거 줄을 저장할 때와 화면 마스킹 양쪽에서 쓴다 (마스킹 토글과 무관하게 항상 적용).
 */
export const MAC_LIKE = /\b([0-9A-Fa-f]{2})([:-])([0-9A-Fa-f]{2})\2([0-9A-Fa-f]{2})(?:\2[0-9A-Fa-f]{2}){3}\b/g;

export function scrubNetworkIds(text: string): string {
  if (text.indexOf(':') === -1 && text.indexOf('-') === -1) return text;
  return text.replace(MAC_LIKE, (_m, a: string, sep: string, b: string, c: string) => `${a}${sep}${b}${sep}${c}${sep}••${sep}••${sep}••`);
}
