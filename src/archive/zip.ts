/**
 * ZIP 리더 (Galaxy bugreport / SysDump 용).
 *
 * 파일 끝의 중앙 디렉터리만 먼저 읽어 항목 목록을 얻고, 필요한 항목만 Blob.slice 로 잘라
 * 브라우저 내장 DecompressionStream('deflate-raw') 으로 스트리밍 해제한다.
 * 나머지 항목(로그 묶음·트레이스·이미지 등)은 디스크에서 한 바이트도 읽지 않는다.
 *
 * 지원: stored(0) / deflate(8), 데이터 디스크립터(bit 3), ZIP64, UTF-8 파일명.
 * 미지원: 암호화(bit 0), 분할 ZIP, 기타 압축 방식 → ZipFormatError
 */
import { byteLimit, formatLimit, LimitError, MAX_ZIP_BODY_BYTES } from './limits';
import { byteCounter, decompressor } from './openArchive';

export interface ZipEntry {
  name: string;
  method: number;
  flags: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export class ZipFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipFormatError';
  }
}

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const EOCD_MIN = 22;
const MAX_COMMENT = 0xffff;
/** 중앙 디렉터리 상한: bugreport 는 수천 항목이어도 수 MB 이내다. */
const MAX_DIRECTORY_BYTES = 64 * 1024 * 1024;

const utf8 = new TextDecoder('utf-8');

async function view(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

function u64(v: DataView, offset: number): number {
  return v.getUint32(offset, true) + v.getUint32(offset + 4, true) * 2 ** 32;
}

/** 파일 앞 4바이트가 ZIP 서명(PK\x03\x04, 빈 ZIP 은 PK\x05\x06)인지 */
export function isZipSignature(head: Uint8Array): boolean {
  return head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && ((head[2] === 3 && head[3] === 4) || (head[2] === 5 && head[3] === 6));
}

export function supportsDeflateRaw(): boolean {
  if (typeof DecompressionStream === 'undefined') return false;
  try {
    new DecompressionStream('deflate-raw' as CompressionFormat);
    return true;
  } catch {
    return false;
  }
}

/** 중앙 디렉터리를 읽어 항목 목록을 돌려준다 (파일 끝 일부 + 디렉터리만 읽음). */
export async function readZipDirectory(blob: Blob): Promise<ZipEntry[]> {
  const size = blob.size;
  if (size < EOCD_MIN) throw new ZipFormatError('ZIP 파일이 너무 작습니다.');
  // 주석 없는 ZIP(대부분)은 끝 레코드가 마지막 22바이트에 있다. 짧게 먼저 읽고, 없을 때만 주석 최대 길이까지 넓힌다.
  let tail: DataView = new DataView(new ArrayBuffer(0));
  let eocd = -1;
  for (const want of [EOCD_MIN + 20 + 22, EOCD_MIN + MAX_COMMENT + 20]) {
    const tailLength = Math.min(size, want);
    tail = await view(blob, size - tailLength, size);
    for (let i = tailLength - EOCD_MIN; i >= 0; i--) {
      if (tail.getUint32(i, true) === SIG_EOCD) {
        eocd = i;
        break;
      }
    }
    if (eocd >= 0 || tailLength === size) break;
  }
  if (eocd < 0) throw new ZipFormatError('ZIP 끝 레코드를 찾지 못했습니다. 파일이 끝까지 받아지지 않았거나 ZIP 이 아닙니다.');

  if (tail.getUint16(eocd + 4, true) !== 0 || tail.getUint16(eocd + 6, true) !== 0) {
    throw new ZipFormatError('여러 파일로 나뉜(분할) ZIP 은 지원하지 않습니다.');
  }
  let count = tail.getUint16(eocd + 10, true);
  let dirSize = tail.getUint32(eocd + 12, true);
  let dirOffset = tail.getUint32(eocd + 16, true);

  if (count === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff) {
    const locator = eocd - 20;
    if (locator < 0 || tail.getUint32(locator, true) !== SIG_ZIP64_LOCATOR) {
      throw new ZipFormatError('ZIP64 위치 레코드를 찾지 못했습니다.');
    }
    const z64Offset = u64(tail, locator + 8);
    const z64 = await view(blob, z64Offset, z64Offset + 56);
    if (z64.byteLength < 56 || z64.getUint32(0, true) !== SIG_ZIP64_EOCD) throw new ZipFormatError('ZIP64 끝 레코드가 손상되었습니다.');
    count = u64(z64, 32);
    dirSize = u64(z64, 40);
    dirOffset = u64(z64, 48);
  }
  if (dirOffset + dirSize > size) throw new ZipFormatError('ZIP 목록이 파일 범위를 벗어납니다. 파일이 잘렸을 수 있습니다.');
  if (dirSize > MAX_DIRECTORY_BYTES) throw new ZipFormatError('ZIP 목록이 비정상적으로 큽니다.');

  const dir = await view(blob, dirOffset, dirOffset + dirSize);
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > dir.byteLength || dir.getUint32(p, true) !== SIG_CENTRAL) throw new ZipFormatError('ZIP 목록이 손상되었습니다.');
    const flags = dir.getUint16(p + 8, true);
    const method = dir.getUint16(p + 10, true);
    let compressedSize = dir.getUint32(p + 20, true);
    let uncompressedSize = dir.getUint32(p + 24, true);
    const nameLength = dir.getUint16(p + 28, true);
    const extraLength = dir.getUint16(p + 30, true);
    const commentLength = dir.getUint16(p + 32, true);
    let localHeaderOffset = dir.getUint32(p + 42, true);
    const nameStart = p + 46;
    const name = utf8.decode(new Uint8Array(dir.buffer, dir.byteOffset + nameStart, nameLength));

    // ZIP64 확장 필드(0x0001): 0xFFFFFFFF 로 표시된 값만 순서대로 들어 있다.
    let e = nameStart + nameLength;
    const extraEnd = e + extraLength;
    while (e + 4 <= extraEnd) {
      const id = dir.getUint16(e, true);
      const len = dir.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (uncompressedSize === 0xffffffff) {
          uncompressedSize = u64(dir, q);
          q += 8;
        }
        if (compressedSize === 0xffffffff) {
          compressedSize = u64(dir, q);
          q += 8;
        }
        if (localHeaderOffset === 0xffffffff) localHeaderOffset = u64(dir, q);
      }
      e += 4 + len;
    }
    entries.push({ name, method, flags, compressedSize, uncompressedSize, localHeaderOffset });
    p = extraEnd + commentLength;
  }
  return entries;
}

/**
 * 항목 하나를 압축 해제된 바이트 스트림으로 연다.
 * onCompressedBytes 는 이 항목에서 읽은 압축 바이트 누계를 받는다 (진행률용).
 */
export async function openZipEntry(
  blob: Blob,
  entry: ZipEntry,
  onCompressedBytes?: (total: number) => void,
  maxBytes = MAX_ZIP_BODY_BYTES,
): Promise<ReadableStream<Uint8Array>> {
  if (entry.flags & 0x1) throw new ZipFormatError(`암호화된 ZIP 항목(${entry.name})은 열 수 없습니다. 암호 없이 다시 저장해 주세요.`);
  if (entry.method !== 0 && entry.method !== 8) throw new ZipFormatError(`지원하지 않는 압축 방식(${entry.method})입니다: ${entry.name}`);
  if (entry.uncompressedSize > maxBytes) {
    throw new LimitError(`${entry.name} 의 압축을 풀면 ${formatLimit(maxBytes)} 를 넘습니다. 분석하지 않았습니다.`);
  }

  const local = await view(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
  if (local.byteLength < 30 || local.getUint32(0, true) !== SIG_LOCAL) throw new ZipFormatError(`ZIP 항목 머리가 손상되었습니다: ${entry.name}`);
  // 로컬 헤더의 이름·확장 길이는 중앙 디렉터리 값과 다를 수 있어 따로 읽는다.
  const dataStart = entry.localHeaderOffset + 30 + local.getUint16(26, true) + local.getUint16(28, true);
  let raw: ReadableStream<Uint8Array> = blob.slice(dataStart, dataStart + entry.compressedSize).stream();
  if (onCompressedBytes) raw = raw.pipeThrough(byteCounter(onCompressedBytes));
  if (entry.method === 0) return raw;
  if (!supportsDeflateRaw()) {
    throw new ZipFormatError('이 브라우저는 ZIP 압축 해제(DecompressionStream deflate-raw)를 지원하지 않습니다. 최신 Chrome·삼성 인터넷·Safari 16.4 이상이 필요합니다.');
  }
  // 중앙 디렉터리에 적힌 해제 크기보다 많이 풀리면 멈춘다 (크기를 속인 압축 폭탄 대비)
  return raw
    .pipeThrough(decompressor('deflate-raw'))
    .pipeThrough(byteLimit(entry.uncompressedSize, () => `${entry.name} 이(가) 선언된 크기보다 많이 풀립니다. 손상되었거나 압축 폭탄으로 의심되어 중단했습니다.`));
}

/** 작은 텍스트 항목(main_entry.txt 등)을 문자열로 읽는다. */
export async function readZipText(blob: Blob, entry: ZipEntry, limit = 64 * 1024): Promise<string> {
  if (entry.uncompressedSize > limit) throw new ZipFormatError(`${entry.name} 이(가) 너무 큽니다.`);
  const stream = await openZipEntry(blob, entry, undefined, limit);
  return new Response(stream).text();
}
