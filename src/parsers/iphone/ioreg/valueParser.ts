/**
 * ioreg 텍스트 출력의 속성 값 파서 (재귀 하강, 순수 함수).
 *   "str"            OSString
 *   <"a","b">        NUL 로 구분된 문자열 데이터
 *   <0a000000>       hex 데이터
 *   {"k"=v,"k2"=v}   딕셔너리
 *   (v1,v2)          배열
 *   123 / 0x1f / -1  숫자,  Yes / No  불리언
 * 해석할 수 없으면 { kind: 'raw' } 로 원문을 보존한다.
 */
export type IOValue =
  | { kind: 'string'; value: string }
  | { kind: 'data'; strings: string[] | null; bytes: Uint8Array | null; raw: string }
  | { kind: 'number'; value: number; raw: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'dict'; entries: Record<string, IOValue> }
  | { kind: 'array'; items: IOValue[] }
  | { kind: 'raw'; value: string };

class ParseError extends Error {}

const MAX_DEPTH = 32;

class Parser {
  private i = 0;
  private readonly s: string;
  constructor(s: string) {
    this.s = s;
  }

  eof(): boolean {
    return this.i >= this.s.length;
  }

  ws(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }

  value(depth = 0): IOValue {
    if (depth > MAX_DEPTH) throw new ParseError('too deep');
    this.ws();
    const c = this.s[this.i];
    if (c === '"') return { kind: 'string', value: this.quoted() };
    if (c === '<') return this.data();
    if (c === '{') return this.dict(depth);
    if (c === '(') return this.array(depth);
    return this.scalar();
  }

  private quoted(): string {
    this.i++; // "
    let out = '';
    while (this.i < this.s.length) {
      const ch = this.s[this.i++];
      if (ch === '\\' && this.i < this.s.length) {
        out += this.s[this.i++];
        continue;
      }
      if (ch === '"') return out;
      out += ch;
    }
    throw new ParseError('unterminated string');
  }

  private data(): IOValue {
    const start = this.i;
    this.i++; // <
    this.ws();
    if (this.s[this.i] === '"') {
      const strings: string[] = [];
      for (;;) {
        this.ws();
        strings.push(this.quoted());
        this.ws();
        const ch = this.s[this.i++];
        if (ch === ',') continue;
        if (ch === '>') break;
        throw new ParseError('bad data string list');
      }
      return { kind: 'data', strings, bytes: null, raw: this.s.slice(start, this.i) };
    }
    const end = this.s.indexOf('>', this.i);
    if (end === -1) throw new ParseError('unterminated data');
    const hex = this.s.slice(this.i, end).replace(/\s+/g, '');
    this.i = end + 1;
    const raw = this.s.slice(start, this.i);
    if (!/^[0-9a-fA-F]*$/.test(hex) || hex.length % 2 !== 0) {
      return { kind: 'data', strings: null, bytes: null, raw };
    }
    const bytes = new Uint8Array(hex.length / 2);
    for (let k = 0; k < bytes.length; k++) bytes[k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16);
    return { kind: 'data', strings: null, bytes, raw };
  }

  private dict(depth: number): IOValue {
    this.i++; // {
    const entries: Record<string, IOValue> = {};
    this.ws();
    if (this.s[this.i] === '}') {
      this.i++;
      return { kind: 'dict', entries };
    }
    for (;;) {
      this.ws();
      if (this.s[this.i] !== '"') throw new ParseError('dict key');
      const key = this.quoted();
      this.ws();
      if (this.s[this.i] !== '=') throw new ParseError('dict =');
      this.i++;
      // '__proto__' 같은 키도 프로토타입이 아니라 자기 속성으로 둔다 (악의적 입력 대비)
      Object.defineProperty(entries, key, { value: this.value(depth + 1), enumerable: true, writable: true, configurable: true });
      this.ws();
      const ch = this.s[this.i++];
      if (ch === ',') continue;
      if (ch === '}') return { kind: 'dict', entries };
      throw new ParseError('dict separator');
    }
  }

  private array(depth: number): IOValue {
    this.i++; // (
    const items: IOValue[] = [];
    this.ws();
    if (this.s[this.i] === ')') {
      this.i++;
      return { kind: 'array', items };
    }
    for (;;) {
      items.push(this.value(depth + 1));
      this.ws();
      const ch = this.s[this.i++];
      if (ch === ',') continue;
      if (ch === ')') return { kind: 'array', items };
      throw new ParseError('array separator');
    }
  }

  private scalar(): IOValue {
    const start = this.i;
    while (this.i < this.s.length && !',})>'.includes(this.s[this.i])) this.i++;
    const token = this.s.slice(start, this.i).trim();
    if (token === 'Yes') return { kind: 'bool', value: true };
    if (token === 'No') return { kind: 'bool', value: false };
    if (/^-?\d+$/.test(token)) return { kind: 'number', value: Number(token), raw: token };
    if (/^0x[0-9a-f]+$/i.test(token)) return { kind: 'number', value: parseInt(token.slice(2), 16), raw: token };
    if (/^-?\d+\.\d+(e[+-]?\d+)?$/i.test(token)) return { kind: 'number', value: Number(token), raw: token };
    if (token === '') throw new ParseError('empty value');
    return { kind: 'raw', value: token };
  }
}

export function parseIOValue(raw: string): IOValue {
  const text = raw.trim();
  try {
    const parser = new Parser(text);
    const value = parser.value();
    parser.ws();
    return parser.eof() ? value : { kind: 'raw', value: text };
  } catch {
    return { kind: 'raw', value: text };
  }
}

/** 끝의 NUL 을 제거하고, 전부 출력 가능한 ASCII 면 문자열로 바꾼다. */
export function decodePrintable(bytes: Uint8Array): string | null {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  if (end === 0) return null;
  let out = '';
  for (let k = 0; k < end; k++) {
    const b = bytes[k];
    if (b < 0x20 || b > 0x7e) return null;
    out += String.fromCharCode(b);
  }
  return out;
}

/** 리틀엔디언 부호 없는 정수 (최대 8바이트). */
export function bytesToUintLE(bytes: Uint8Array | null): number | null {
  if (!bytes || bytes.length === 0 || bytes.length > 8) return null;
  let v = 0;
  for (let k = bytes.length - 1; k >= 0; k--) v = v * 256 + bytes[k];
  return v;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

export function ioToString(v: IOValue | undefined): string | null {
  if (!v) return null;
  switch (v.kind) {
    case 'string':
      return v.value;
    case 'data':
      if (v.strings && v.strings.length) return v.strings[0];
      return v.bytes ? decodePrintable(v.bytes) : null;
    case 'number':
      return String(v.value);
    case 'bool':
      return v.value ? 'Yes' : 'No';
    case 'raw':
      return v.value;
    default:
      return null;
  }
}

export function ioToStrings(v: IOValue | undefined): string[] {
  if (!v) return [];
  if (v.kind === 'data' && v.strings) return v.strings;
  const s = ioToString(v);
  return s === null ? [] : [s];
}

export function ioToNumber(v: IOValue | undefined): number | null {
  if (!v) return null;
  switch (v.kind) {
    case 'number':
      return v.value;
    case 'data': {
      if (v.strings && v.strings.length) return numericString(v.strings[0]);
      return bytesToUintLE(v.bytes);
    }
    case 'string':
    case 'raw':
      return numericString(v.value);
    default:
      return null;
  }
}

function numericString(s: string): number | null {
  const t = s.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t.slice(2), 16);
  return null;
}

/** 출력 불가 데이터라도 식별 문자열이 필요할 때: 문자열 우선, 아니면 hex. */
export function ioToIdentifier(v: IOValue | undefined): string | null {
  const s = ioToString(v);
  if (s !== null && s.trim() !== '') return s.trim();
  if (v?.kind === 'data' && v.bytes && v.bytes.length) return bytesToHex(v.bytes).toUpperCase();
  return null;
}

export function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[\s_-]/g, '');
}

/** 딕셔너리/배열을 재귀 탐색해 키 조건에 맞는 값을 찾는다. */
export function ioFind(
  v: IOValue | undefined,
  match: (key: string) => boolean,
  maxDepth = 6,
  path: string[] = [],
): { path: string[]; key: string; value: IOValue }[] {
  if (!v || maxDepth < 0) return [];
  const out: { path: string[]; key: string; value: IOValue }[] = [];
  if (v.kind === 'dict') {
    for (const [key, child] of Object.entries(v.entries)) {
      if (match(key)) out.push({ path: [...path, key], key, value: child });
      out.push(...ioFind(child, match, maxDepth - 1, [...path, key]));
    }
  } else if (v.kind === 'array') {
    v.items.forEach((child, idx) => out.push(...ioFind(child, match, maxDepth - 1, [...path, `[${idx}]`])));
  }
  return out;
}
