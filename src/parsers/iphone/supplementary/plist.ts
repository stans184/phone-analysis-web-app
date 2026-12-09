/**
 * plist 파서 (XML / 바이너리 bplist00). Web Worker 에는 DOMParser 가 없어 직접 구현한다.
 * XML 은 각 <key> 의 줄 번호를 함께 기록해 근거 표시에 쓴다.
 */
import { metricKeyOf, type MetricSample } from '../metrics';
import type { Evidence } from '../../common/types';

export type PlistValue =
  | string
  | number
  | boolean
  | null
  | Date
  | Uint8Array
  | PlistValue[]
  | { [key: string]: PlistValue };

export interface ParsedPlist {
  format: 'xml' | 'binary';
  root: PlistValue;
  /** 'a.b.c' 키 경로 → XML 줄 번호 */
  keyLines: Map<string, number>;
}

export class PlistError extends Error {}

const MAX_DEPTH = 64;

/** '__proto__' 같은 키도 프로토타입이 아니라 자기 속성으로 둔다 (악의적 plist 대비) */
function setOwn(obj: Record<string, PlistValue>, key: string, value: PlistValue): void {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
}

/* ------------------------------ XML ------------------------------ */

interface XmlToken {
  index: number;
  closing: boolean;
  /** 태그 이름 (글자 데이터면 null) */
  tag: string | null;
  selfClosing: boolean;
  chars?: string;
}

function isAsciiLetter(c: number): boolean {
  return (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
}

/**
 * 선형 시간 XML 토큰화. '<' · '>' · 닫는 표시를 indexOf 로만 찾는다.
 * (이전 정규식은 닫히지 않은 '<?' 나 '<a' 가 반복되면 매 위치에서 끝까지 다시 훑어 4MB 에서 수십 분이 걸렸다)
 * 처리 명령·주석·DOCTYPE 은 건너뛰고, 닫히지 않은 태그를 만나면 거기서 멈춘다.
 */
function* xmlTokens(text: string): Generator<XmlToken> {
  const n = text.length;
  let i = 0;
  while (i < n) {
    const lt = text.indexOf('<', i);
    if (lt === -1) {
      yield { index: i, closing: false, tag: null, selfClosing: false, chars: text.slice(i) };
      return;
    }
    if (lt > i) yield { index: i, closing: false, tag: null, selfClosing: false, chars: text.slice(i, lt) };
    const skipTo = (close: string, from: number) => {
      const end = text.indexOf(close, from);
      return end === -1 ? -1 : end + close.length;
    };
    let next: number;
    if (text.startsWith('<?', lt)) next = skipTo('?>', lt + 2);
    else if (text.startsWith('<!--', lt)) next = skipTo('-->', lt + 4);
    else if (text.startsWith('<!', lt)) next = skipTo('>', lt + 2);
    else {
      const gt = text.indexOf('>', lt + 1);
      if (gt === -1) return;
      let inner = text.slice(lt + 1, gt);
      const closing = inner.startsWith('/');
      if (closing) inner = inner.slice(1);
      let k = 0;
      while (k < inner.length && isAsciiLetter(inner.charCodeAt(k))) k++;
      yield { index: lt, closing, tag: k > 0 ? inner.slice(0, k) : null, selfClosing: inner.endsWith('/') };
      next = gt + 1;
    }
    if (next === -1) return;
    i = next;
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, '&');
}

interface Frame {
  type: 'dict' | 'array' | 'scalar';
  tag: string;
  value: PlistValue;
  pendingKey?: string;
  text: string;
  path: string[];
}

export function parseXmlPlist(text: string): ParsedPlist {
  const keyLines = new Map<string, number>();
  const stack: Frame[] = [];
  let root: PlistValue | undefined;
  let line = 1;
  let lastIndex = 0;
  let currentKeyLine = 1;
  let collectingKey = false;
  let keyText = '';

  const countLines = (upTo: number) => {
    for (let i = lastIndex; i < upTo; i++) if (text.charCodeAt(i) === 10) line++;
    lastIndex = upTo;
  };

  const attach = (value: PlistValue) => {
    const parent = stack[stack.length - 1];
    if (!parent) {
      root = value;
      return;
    }
    if (parent.type === 'array') (parent.value as PlistValue[]).push(value);
    else if (parent.type === 'dict') {
      if (parent.pendingKey === undefined) throw new PlistError('dict 값 앞에 key 가 없습니다.');
      setOwn(parent.value as Record<string, PlistValue>, parent.pendingKey, value);
      parent.pendingKey = undefined;
    }
  };

  const childPath = (): string[] => {
    const parent = stack[stack.length - 1];
    if (!parent) return [];
    if (parent.type === 'dict') return [...parent.path, parent.pendingKey ?? '?'];
    return [...parent.path, `[${(parent.value as PlistValue[]).length}]`];
  };

  for (const token of xmlTokens(text)) {
    countLines(token.index);
    const { closing, tag: tagName, selfClosing, chars } = token;
    if (chars !== undefined) {
      if (collectingKey) keyText += chars;
      else if (stack.length && stack[stack.length - 1].type === 'scalar') stack[stack.length - 1].text += chars;
      continue;
    }
    if (!tagName) continue;
    const tag = tagName.toLowerCase();
    if (tag === 'plist') continue;
    if (stack.length > MAX_DEPTH) throw new PlistError('plist 중첩이 너무 깊습니다.');

    if (tag === 'key') {
      if (!closing) {
        collectingKey = true;
        keyText = '';
        currentKeyLine = line;
        if (selfClosing) collectingKey = false;
      } else {
        collectingKey = false;
        const parent = stack[stack.length - 1];
        if (parent?.type === 'dict') {
          parent.pendingKey = decodeEntities(keyText);
          keyLines.set([...parent.path, parent.pendingKey].join('.'), currentKeyLine);
        }
      }
      continue;
    }

    if (tag === 'true' || tag === 'false') {
      if (!closing) attach(tag === 'true');
      continue;
    }

    if (tag === 'dict' || tag === 'array') {
      if (!closing) {
        const value: PlistValue = tag === 'dict' ? {} : [];
        const path = childPath();
        if (selfClosing) {
          attach(value);
          continue;
        }
        stack.push({ type: tag, tag, value, text: '', path });
      } else {
        const frame = stack.pop();
        if (!frame || frame.tag !== tag) throw new PlistError(`닫는 태그 불일치: ${tag}`);
        attach(frame.value);
      }
      continue;
    }

    // string / integer / real / date / data
    if (!closing) {
      if (selfClosing) {
        attach(tag === 'string' ? '' : null);
        continue;
      }
      stack.push({ type: 'scalar', tag, value: null, text: '', path: childPath() });
    } else {
      const frame = stack.pop();
      if (!frame || frame.tag !== tag) throw new PlistError(`닫는 태그 불일치: ${tag}`);
      const raw = decodeEntities(frame.text);
      let value: PlistValue;
      switch (tag) {
        case 'integer':
        case 'real':
          value = Number(raw.trim());
          break;
        case 'date':
          value = new Date(raw.trim());
          break;
        case 'data':
          value = base64ToBytes(raw.replace(/\s+/g, ''));
          break;
        default:
          value = raw;
      }
      attach(value);
    }
  }
  if (root === undefined) throw new PlistError('plist 루트 값을 찾지 못했습니다.');
  return { format: 'xml', root, keyLines };
}

function base64ToBytes(b64: string): Uint8Array {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return new Uint8Array(0);
  }
}

/* ---------------------------- Binary ----------------------------- */

const APPLE_EPOCH_MS = 978307200000;
/** 객체 생성 상한: 같은 객체를 여러 번 참조해 크기를 부풀리는 plist(참조 폭탄)를 막는다 */
const MAX_OBJECTS = 200_000;

export function parseBinaryPlist(bytes: Uint8Array): ParsedPlist {
  const magic = String.fromCharCode(...bytes.subarray(0, 8));
  if (!magic.startsWith('bplist0')) throw new PlistError('바이너리 plist 가 아닙니다.');
  if (bytes.length < 40) throw new PlistError('바이너리 plist 가 너무 짧습니다.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const trailer = bytes.length - 32;
  const offsetSize = bytes[trailer + 6];
  const refSize = bytes[trailer + 7];
  const numObjects = Number(view.getBigUint64(trailer + 8));
  const topObject = Number(view.getBigUint64(trailer + 16));
  const tableOffset = Number(view.getBigUint64(trailer + 24));
  if (!offsetSize || !refSize || tableOffset + numObjects * offsetSize > trailer) {
    throw new PlistError('바이너리 plist 트레일러가 손상되었습니다.');
  }

  const readUint = (pos: number, size: number): number => {
    let v = 0;
    for (let i = 0; i < size; i++) v = v * 256 + bytes[pos + i];
    return v;
  };
  const objectOffset = (ref: number): number => {
    if (ref >= numObjects) throw new PlistError('잘못된 객체 참조');
    return readUint(tableOffset + ref * offsetSize, offsetSize);
  };

  /** 길이 필드를 읽고, 뒤따르는 데이터(length × unit 바이트)가 파일 안에 있는지 확인한다 */
  const readLength = (pos: number, low: number, unit = 1): { length: number; start: number } => {
    let length = low;
    let start = pos + 1;
    if (low === 0x0f) {
      const marker = bytes[pos + 1] ?? 0;
      const intSize = 1 << (marker & 0x0f);
      length = readUint(pos + 2, intSize);
      start = pos + 2 + intSize;
    }
    if (!Number.isSafeInteger(length) || length < 0 || start + length * unit > trailer) {
      throw new PlistError('바이너리 plist 길이 필드가 파일 크기를 넘습니다.');
    }
    return { length, start };
  };

  let budget = MAX_OBJECTS;
  const readObject = (ref: number, depth: number): PlistValue => {
    if (depth > MAX_DEPTH) throw new PlistError('plist 중첩이 너무 깊습니다.');
    if (--budget < 0) throw new PlistError('plist 객체가 너무 많습니다 (같은 객체를 반복 참조하는 비정상 파일).');
    const pos = objectOffset(ref);
    const marker = bytes[pos];
    const high = marker >> 4;
    const low = marker & 0x0f;
    switch (high) {
      case 0x0:
        return low === 0x08 ? false : low === 0x09 ? true : null;
      case 0x1: {
        const size = 1 << low;
        if (size === 8) return Number(view.getBigInt64(pos + 1));
        return readUint(pos + 1, size);
      }
      case 0x2:
        return low === 2 ? view.getFloat32(pos + 1) : view.getFloat64(pos + 1);
      case 0x3:
        return new Date(APPLE_EPOCH_MS + view.getFloat64(pos + 1) * 1000);
      case 0x4: {
        const { length, start } = readLength(pos, low);
        return bytes.slice(start, start + length);
      }
      case 0x5: {
        const { length, start } = readLength(pos, low);
        return String.fromCharCode(...bytes.subarray(start, start + length));
      }
      case 0x6: {
        const { length, start } = readLength(pos, low, 2);
        let s = '';
        for (let i = 0; i < length; i++) s += String.fromCharCode(view.getUint16(start + i * 2));
        return s;
      }
      case 0x8:
        return readUint(pos + 1, low + 1);
      case 0xa: {
        const { length, start } = readLength(pos, low, refSize);
        const out: PlistValue[] = [];
        for (let i = 0; i < length; i++) out.push(readObject(readUint(start + i * refSize, refSize), depth + 1));
        return out;
      }
      case 0xd: {
        const { length, start } = readLength(pos, low, refSize * 2);
        const out: Record<string, PlistValue> = {};
        for (let i = 0; i < length; i++) {
          const key = readObject(readUint(start + i * refSize, refSize), depth + 1);
          const value = readObject(readUint(start + (length + i) * refSize, refSize), depth + 1);
          setOwn(out, String(key), value);
        }
        return out;
      }
      default:
        throw new PlistError(`지원하지 않는 plist 객체 형식 0x${marker.toString(16)}`);
    }
  };

  return { format: 'binary', root: readObject(topObject, 0), keyLines: new Map() };
}

export function parsePlist(bytes: Uint8Array): ParsedPlist {
  if (bytes.length >= 8 && bytes[0] === 0x62 && bytes[1] === 0x70) return parseBinaryPlist(bytes); // "bp"
  return parseXmlPlist(new TextDecoder('utf-8').decode(bytes));
}

/* ------------------------- 배터리 값 추출 -------------------------- */

export interface PlistBatteryResult {
  file: string;
  format: 'xml' | 'binary';
  samples: MetricSample[];
}

export function extractPlistBattery(file: string, plist: ParsedPlist): PlistBatteryResult {
  const samples: MetricSample[] = [];
  let order = 0;
  const visit = (value: PlistValue, path: string[], depth: number) => {
    if (depth > MAX_DEPTH || value === null || value instanceof Date || value instanceof Uint8Array) return;
    if (Array.isArray(value)) {
      value.forEach((v, i) => visit(v, [...path, `[${i}]`], depth + 1));
      return;
    }
    if (typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        const metric = metricKeyOf(key);
        const keyPath = [...path, key];
        if (metric && typeof child === 'number') {
          const dotted = keyPath.join('.');
          const line = plist.keyLines.get(dotted) ?? null;
          const evidence: Evidence = {
            file,
            line,
            text: plist.format === 'xml' ? `<key>${key}</key> … ${child}` : `${dotted} = ${child}`,
            context: `plist 키 경로: ${dotted}`,
          };
          samples.push({ key: metric, value: child, timestamp: null, order: order++, evidence });
        } else {
          visit(child, keyPath, depth + 1);
        }
      }
    }
  };
  visit(plist.root, [], 0);
  return { file, format: plist.format, samples };
}
