/** TAR(ustar / GNU / PAX) 헤더 디코딩 — 순수 함수 모음. */

export const BLOCK_SIZE = 512;

export interface TarHeader {
  name: string;
  size: number;
  mtime: number;
  typeflag: string;
  linkname: string;
  magic: string;
  prefix: string;
  checksumOk: boolean;
}

const utf8 = new TextDecoder('utf-8');

export function isZeroBlock(block: Uint8Array): boolean {
  for (let i = 0; i < block.length; i++) if (block[i] !== 0) return false;
  return true;
}

function readString(block: Uint8Array, offset: number, length: number): string {
  let end = offset;
  const limit = offset + length;
  while (end < limit && block[end] !== 0) end++;
  return utf8.decode(block.subarray(offset, end));
}

/** 8진수 숫자 필드. 최상위 비트가 1이면 GNU base-256(빅엔디언 이진수) 인코딩. */
export function readNumeric(block: Uint8Array, offset: number, length: number): number {
  const first = block[offset];
  if (first & 0x80) {
    if (first === 0xff) return -1; // 음수(사용하지 않음)
    let value = first & 0x7f;
    for (let i = 1; i < length; i++) value = value * 256 + block[offset + i];
    return value;
  }
  const text = readString(block, offset, length).trim();
  if (text === '') return 0;
  const value = parseInt(text, 8);
  return Number.isNaN(value) ? 0 : value;
}

export function checksumMatches(block: Uint8Array): boolean {
  const stored = readNumeric(block, 148, 8);
  let unsigned = 0;
  let signed = 0;
  for (let i = 0; i < BLOCK_SIZE; i++) {
    const byte = i >= 148 && i < 156 ? 0x20 : block[i];
    unsigned += byte;
    signed += byte > 127 ? byte - 256 : byte;
  }
  return stored === unsigned || stored === signed;
}

export function parseTarHeader(block: Uint8Array): TarHeader {
  if (block.length !== BLOCK_SIZE) throw new RangeError('TAR 헤더는 512바이트여야 합니다.');
  return {
    name: readString(block, 0, 100),
    size: readNumeric(block, 124, 12),
    mtime: readNumeric(block, 136, 12),
    typeflag: block[156] === 0 ? '0' : String.fromCharCode(block[156]),
    linkname: readString(block, 157, 100),
    magic: readString(block, 257, 6),
    prefix: readString(block, 345, 155),
    checksumOk: checksumMatches(block),
  };
}

/** PAX 확장 헤더 레코드("<len> <key>=<value>\n")를 파싱한다. len 은 레코드 전체 바이트 수. */
export function parsePaxRecords(data: Uint8Array): Record<string, string> {
  const records: Record<string, string> = {};
  let pos = 0;
  while (pos < data.length) {
    let space = pos;
    while (space < data.length && data[space] !== 0x20) space++;
    const len = parseInt(utf8.decode(data.subarray(pos, space)), 10);
    if (!Number.isFinite(len) || len <= 0 || pos + len > data.length) break;
    const record = utf8.decode(data.subarray(space + 1, pos + len));
    const eq = record.indexOf('=');
    if (eq > 0) {
      const value = record.endsWith('\n') ? record.slice(eq + 1, -1) : record.slice(eq + 1);
      records[record.slice(0, eq)] = value;
    }
    pos += len;
  }
  return records;
}

/** GNU LongName 데이터는 NUL 로 끝난다. */
export function decodeLongName(data: Uint8Array): string {
  let end = data.length;
  while (end > 0 && data[end - 1] === 0) end--;
  return utf8.decode(data.subarray(0, end));
}

export function paddingFor(size: number): number {
  const rem = size % BLOCK_SIZE;
  return rem === 0 ? 0 : BLOCK_SIZE - rem;
}

export function normalizeEntryPath(path: string): string {
  let p = path.replace(/\\/g, '/');
  while (p.startsWith('./')) p = p.slice(2);
  return p;
}
