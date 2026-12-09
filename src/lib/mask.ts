/**
 * 민감 값(시리얼 등) 마스킹. 제조사 판별에 쓰는 앞 3자리와 뒤 2자리만 남긴다.
 * 근거 원문 줄에도 같은 규칙을 적용하며, hex 로 인코딩된 형태(<47394e…>)까지 가린다.
 */
export const MASK_CHAR = '•';
const MAX_MASK_RUN = 10;

export function maskSerial(value: string): string {
  if (value.length <= 5) return MASK_CHAR.repeat(value.length);
  return `${value.slice(0, 3)}${MASK_CHAR.repeat(Math.min(value.length - 5, MAX_MASK_RUN))}${value.slice(-2)}`;
}

function asciiHex(value: string): string | null {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 0x7e) return null;
    out += code.toString(16).padStart(2, '0');
  }
  return out;
}

function maskHex(hex: string): string {
  return `${hex.slice(0, 6)}${MASK_CHAR.repeat(Math.min(hex.length - 6, MAX_MASK_RUN))}`;
}

export interface Masker {
  readonly enabled: boolean;
  value(text: string): string;
  text(text: string): string;
}

/** 민감 값 목록으로 마스커를 만든다. enabled=false 면 원문을 그대로 돌려준다. */
export function createMasker(sensitiveValues: string[], enabled: boolean): Masker {
  const pairs: [string, string][] = [];
  for (const v of sensitiveValues) {
    if (v.length < 4) continue;
    pairs.push([v, maskSerial(v)]);
    const hex = asciiHex(v);
    if (hex) {
      pairs.push([hex, maskHex(hex)]);
      pairs.push([hex.toUpperCase(), maskHex(hex.toUpperCase())]);
    }
  }
  // 긴 값부터 바꿔야 부분 문자열 충돌이 없다.
  pairs.sort((a, b) => b[0].length - a[0].length);
  const sensitive = new Set(sensitiveValues);

  return {
    enabled,
    value(text: string) {
      if (!enabled) return text;
      return sensitive.has(text) ? maskSerial(text) : this.text(text);
    },
    text(text: string) {
      if (!enabled) return text;
      let out = text;
      for (const [from, to] of pairs) if (out.includes(from)) out = out.split(from).join(to);
      return out;
    },
  };
}
