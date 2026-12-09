/**
 * 테스트용 ZIP 생성기 (node:zlib). Android 의 bugreport ZIP 처럼 데이터 디스크립터를 쓰거나,
 * ZIP64 레코드를 강제로 붙인 파일도 만들 수 있다.
 */
import { crc32, deflateRawSync } from 'node:zlib';

export interface ZipSpec {
  name: string;
  data: string | Uint8Array;
  /** 0 = stored, 8 = deflate (기본) */
  method?: 0 | 8;
  /** 로컬 헤더에 크기를 쓰지 않고 데이터 뒤 디스크립터에 쓴다 (bit 3) */
  descriptor?: boolean;
  encrypted?: boolean;
  /** 헤더에 적을 '압축 해제 크기'를 실제와 다르게 (크기를 속인 압축 폭탄 재현용) */
  declaredSize?: number;
}

export interface ZipLayout {
  bytes: Uint8Array;
  /** 항목별 압축 데이터가 놓인 [시작, 끝) 바이트 범위 */
  dataRanges: Record<string, [number, number]>;
}

const encoder = new TextEncoder();

class Writer {
  private chunks: Uint8Array[] = [];
  length = 0;
  bytes(b: Uint8Array) {
    this.chunks.push(b);
    this.length += b.length;
  }
  u16(n: number) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, n, true);
    this.bytes(b);
  }
  u32(n: number) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n >>> 0, true);
    this.bytes(b);
  }
  u64(n: number) {
    this.u32(n % 2 ** 32);
    this.u32(Math.floor(n / 2 ** 32));
  }
  concat(): Uint8Array {
    const out = new Uint8Array(this.length);
    let o = 0;
    for (const c of this.chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }
}

export function buildZip(specs: ZipSpec[], options: { zip64?: boolean } = {}): ZipLayout {
  const w = new Writer();
  const central: { spec: ZipSpec; name: Uint8Array; crc: number; comp: number; size: number; offset: number; flags: number; method: number }[] = [];
  const dataRanges: Record<string, [number, number]> = {};

  for (const spec of specs) {
    const raw = typeof spec.data === 'string' ? encoder.encode(spec.data) : spec.data;
    const method = spec.method ?? 8;
    const body = method === 8 ? new Uint8Array(deflateRawSync(raw)) : raw;
    const crc = crc32(raw);
    const flags = (spec.descriptor ? 0x8 : 0) | 0x800 | (spec.encrypted ? 0x1 : 0);
    const name = encoder.encode(spec.name);
    const offset = w.length;
    w.u32(0x04034b50);
    w.u16(20);
    w.u16(flags);
    w.u16(method);
    w.u16(0);
    w.u16(0x21);
    w.u32(spec.descriptor ? 0 : crc);
    w.u32(spec.descriptor ? 0 : body.length);
    w.u32(spec.descriptor ? 0 : (spec.declaredSize ?? raw.length));
    w.u16(name.length);
    w.u16(0);
    w.bytes(name);
    dataRanges[spec.name] = [w.length, w.length + body.length];
    w.bytes(body);
    if (spec.descriptor) {
      w.u32(0x08074b50);
      w.u32(crc);
      w.u32(body.length);
      w.u32(raw.length);
    }
    central.push({ spec, name, crc, comp: body.length, size: spec.declaredSize ?? raw.length, offset, flags, method });
  }

  const dirStart = w.length;
  for (const c of central) {
    const z64 = options.zip64;
    w.u32(0x02014b50);
    w.u16(0x031e);
    w.u16(z64 ? 45 : 20);
    w.u16(c.flags);
    w.u16(c.method);
    w.u16(0);
    w.u16(0x21);
    w.u32(c.crc);
    w.u32(z64 ? 0xffffffff : c.comp);
    w.u32(z64 ? 0xffffffff : c.size);
    w.u16(c.name.length);
    w.u16(z64 ? 28 : 0);
    w.u16(0);
    w.u16(0);
    w.u16(0);
    w.u32(0);
    w.u32(z64 ? 0xffffffff : c.offset);
    w.bytes(c.name);
    if (z64) {
      w.u16(0x0001);
      w.u16(24);
      w.u64(c.size);
      w.u64(c.comp);
      w.u64(c.offset);
    }
  }
  const dirSize = w.length - dirStart;

  if (options.zip64) {
    const z64Offset = w.length;
    w.u32(0x06064b50);
    w.u64(44);
    w.u16(45);
    w.u16(45);
    w.u32(0);
    w.u32(0);
    w.u64(central.length);
    w.u64(central.length);
    w.u64(dirSize);
    w.u64(dirStart);
    w.u32(0x07064b50);
    w.u32(0);
    w.u64(z64Offset);
    w.u32(1);
  }
  w.u32(0x06054b50);
  w.u16(0);
  w.u16(0);
  w.u16(options.zip64 ? 0xffff : central.length);
  w.u16(options.zip64 ? 0xffff : central.length);
  w.u32(options.zip64 ? 0xffffffff : dirSize);
  w.u32(options.zip64 ? 0xffffffff : dirStart);
  w.u16(0);
  return { bytes: w.concat(), dataRanges };
}

/** slice 로 읽은 범위를 기록하는 Blob (필요한 항목만 읽는지 확인용) */
export class TrackingBlob extends Blob {
  readonly ranges: [number, number][] = [];
  slice(start = 0, end = this.size, contentType?: string): Blob {
    this.ranges.push([start, end]);
    return super.slice(start, end, contentType);
  }
}
