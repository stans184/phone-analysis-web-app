/**
 * 테스트·스크립트용 TAR 생성기 (ustar + PAX / GNU LongLink, base-256 크기).
 * scripts/*.ts 가 Node 타입 스트리핑으로 직접 import 하므로 다른 모듈을 import 하지 않는다.
 */

export interface TarEntryInput {
  path: string;
  data?: Uint8Array | string;
  type?: 'file' | 'directory' | 'symlink';
  linkname?: string;
  mtime?: number;
}

export interface TarBuildOptions {
  /** 100바이트를 넘는 경로를 표현하는 방식 */
  longNames?: 'pax' | 'gnu' | 'prefix';
  /** 크기 필드를 base-256 으로 강제 */
  base256Size?: boolean;
  /** 마지막 레코드 크기 (bsdtar 기본 10240) */
  recordSize?: number;
}

const BLOCK = 512;
const encoder = new TextEncoder();

function toBytes(data: Uint8Array | string | undefined): Uint8Array {
  if (data === undefined) return new Uint8Array(0);
  return typeof data === 'string' ? encoder.encode(data) : data;
}

function writeString(block: Uint8Array, offset: number, length: number, value: string): void {
  const bytes = encoder.encode(value);
  block.set(bytes.subarray(0, length), offset);
}

function writeOctal(block: Uint8Array, offset: number, length: number, value: number): void {
  const text = value.toString(8).padStart(length - 1, '0');
  writeString(block, offset, length, `${text}\0`);
}

function writeBase256(block: Uint8Array, offset: number, length: number, value: number): void {
  let v = value;
  for (let i = offset + length - 1; i > offset; i--) {
    block[i] = v % 256;
    v = Math.floor(v / 256);
  }
  block[offset] = 0x80;
}

export interface HeaderInput {
  name: string;
  size: number;
  typeflag: string;
  linkname?: string;
  mtime?: number;
  prefix?: string;
  base256Size?: boolean;
}

export function tarHeaderBlock(input: HeaderInput): Uint8Array {
  const block = new Uint8Array(BLOCK);
  writeString(block, 0, 100, input.name);
  writeOctal(block, 100, 8, input.typeflag === '5' ? 0o755 : 0o644);
  writeOctal(block, 108, 8, 501);
  writeOctal(block, 116, 8, 501);
  if (input.base256Size || input.size > 0o77777777777) writeBase256(block, 124, 12, input.size);
  else writeOctal(block, 124, 12, input.size);
  writeOctal(block, 136, 12, input.mtime ?? 1_765_000_000);
  block.fill(0x20, 148, 156);
  block[156] = input.typeflag.charCodeAt(0);
  if (input.linkname) writeString(block, 157, 100, input.linkname);
  writeString(block, 257, 6, 'ustar\0');
  writeString(block, 263, 2, '00');
  writeString(block, 265, 32, 'mobile');
  writeString(block, 297, 32, 'mobile');
  if (input.prefix) writeString(block, 345, 155, input.prefix);
  let sum = 0;
  for (let i = 0; i < BLOCK; i++) sum += block[i];
  writeString(block, 148, 8, `${sum.toString(8).padStart(6, '0')}\0 `);
  return block;
}

function padBlock(size: number): Uint8Array {
  const rem = size % BLOCK;
  return new Uint8Array(rem === 0 ? 0 : BLOCK - rem);
}

export function paxRecord(key: string, value: string): string {
  const body = ` ${key}=${value}\n`;
  const bodyLen = encoder.encode(body).length;
  // 길이 필드는 자기 자신의 자릿수까지 포함한다: len = bodyLen + digits(len)
  let len = bodyLen + String(bodyLen).length;
  while (bodyLen + String(len).length !== len) len = bodyLen + String(len).length;
  return `${len}${body}`;
}

/** 엔트리 하나를 TAR 블록들(헤더[+확장] + 데이터 + 패딩)로 만든다. */
export function tarEntryParts(entry: TarEntryInput, options: TarBuildOptions = {}): Uint8Array[] {
  const data = toBytes(entry.data);
  const typeflag = entry.type === 'directory' ? '5' : entry.type === 'symlink' ? '2' : '0';
  const size = entry.type === 'file' || entry.type === undefined ? data.length : 0;
  const parts: Uint8Array[] = [];
  let name = entry.path;
  let prefix: string | undefined;

  if (encoder.encode(entry.path).length > 100) {
    const mode = options.longNames ?? 'pax';
    if (mode === 'pax') {
      const records = encoder.encode(paxRecord('path', entry.path));
      parts.push(tarHeaderBlock({ name: 'PaxHeader/long', size: records.length, typeflag: 'x' }), records, padBlock(records.length));
      name = entry.path.slice(0, 99);
    } else if (mode === 'gnu') {
      const longData = encoder.encode(`${entry.path}\0`);
      parts.push(tarHeaderBlock({ name: '././@LongLink', size: longData.length, typeflag: 'L' }), longData, padBlock(longData.length));
      name = entry.path.slice(0, 99);
    } else {
      const cut = entry.path.lastIndexOf('/', 155);
      prefix = entry.path.slice(0, cut);
      name = entry.path.slice(cut + 1);
    }
  }

  parts.push(
    tarHeaderBlock({
      name,
      size,
      typeflag,
      linkname: entry.linkname,
      mtime: entry.mtime,
      prefix,
      base256Size: options.base256Size,
    }),
  );
  if (size > 0) parts.push(data, padBlock(size));
  return parts;
}

export function tarEndParts(writtenBytes: number, recordSize = 10240): Uint8Array[] {
  const total = writtenBytes + BLOCK * 2;
  const rem = total % recordSize;
  return [new Uint8Array(BLOCK * 2 + (rem === 0 ? 0 : recordSize - rem))];
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export function buildTar(entries: TarEntryInput[], options: TarBuildOptions = {}): Uint8Array {
  const parts = entries.flatMap((e) => tarEntryParts(e, options));
  const written = parts.reduce((n, p) => n + p.length, 0);
  return concatBytes([...parts, ...tarEndParts(written, options.recordSize)]);
}

/** Uint8Array 를 지정한 크기들로 잘라 내보내는 ReadableStream (청크 경계 테스트용). */
export function chunkedStream(data: Uint8Array, sizes: number[] | ((index: number) => number)): ReadableStream<Uint8Array> {
  let offset = 0;
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= data.length) {
        controller.close();
        return;
      }
      const size = typeof sizes === 'function' ? sizes(index) : sizes[index % sizes.length];
      const end = Math.min(data.length, offset + Math.max(1, size));
      controller.enqueue(data.slice(offset, end));
      offset = end;
      index++;
    },
  });
}

export async function gzipBytes(data: Uint8Array): Promise<Uint8Array> {
  // DOM/Node 타입 정의 양쪽에서 통과하도록 ArrayBuffer 복사본을 넘긴다.
  const copy = data.slice().buffer as ArrayBuffer;
  const stream = new Blob([copy]).stream().pipeThrough(
    new CompressionStream('gzip') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>,
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
