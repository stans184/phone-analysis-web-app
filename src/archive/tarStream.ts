import { ByteQueue } from './byteQueue';
import { formatLimit, LimitError } from './limits';
import {
  BLOCK_SIZE,
  decodeLongName,
  isZeroBlock,
  normalizeEntryPath,
  paddingFor,
  parsePaxRecords,
  parseTarHeader,
} from './tarHeader';

export type TarEntryType = 'file' | 'directory' | 'symlink' | 'other';

export interface TarEntryMeta {
  path: string;
  size: number;
  type: TarEntryType;
  mtime: number;
}

/** 선별된 엔트리의 데이터를 청크 단위로 받는 싱크. write 로 넘어오는 뷰는 호출 중에만 유효하다. */
export interface EntrySink {
  write(chunk: Uint8Array): void;
  close(): void;
}

export interface TarStreamOptions {
  /** 엔트리를 받을 싱크를 돌려주면 수집, null 이면 복사 없이 건너뛴다. */
  route(meta: TarEntryMeta): EntrySink | null;
  onEntry?(meta: TarEntryMeta, routed: boolean): void;
  signal?: AbortSignal;
  /** 해제된 TAR 바이트 총량 상한 (압축 폭탄 방어). 넘으면 LimitError */
  maxTotalBytes?: number;
  /** PAX / GNU LongName 같은 메타데이터 엔트리의 최대 크기 (악성 입력 방어). */
  maxMetaSize?: number;
}

export interface TarStreamResult {
  entries: number;
  routed: number;
  /** 해제된 TAR 바이트 수 */
  bytes: number;
  /** 종료 블록(0 블록 2개)을 만나기 전에 스트림이 끝났는지 */
  truncated: boolean;
}

export class TarFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TarFormatError';
  }
}

function entryType(typeflag: string, name: string): TarEntryType {
  switch (typeflag) {
    case '0':
    case '7':
      return name.endsWith('/') ? 'directory' : 'file';
    case '5':
      return 'directory';
    case '2':
      return 'symlink';
    default:
      return 'other';
  }
}

/**
 * 스트리밍 TAR 파서. 전체 아카이브를 메모리에 올리지 않고 헤더를 읽으며
 * route() 가 고른 엔트리만 싱크로 흘려보내고 나머지는 즉시 버린다.
 */
export async function streamTar(
  source: ReadableStream<Uint8Array>,
  options: TarStreamOptions,
): Promise<TarStreamResult> {
  const reader = source.getReader();
  const queue = new ByteQueue();
  const maxMetaSize = options.maxMetaSize ?? 1024 * 1024;
  const maxTotal = options.maxTotalBytes ?? Infinity;
  let eof = false;
  let consumed = 0;
  let received = 0;

  const checkAbort = () => {
    if (options.signal?.aborted) throw options.signal.reason ?? new DOMException('Aborted', 'AbortError');
  };

  const fill = async (n: number): Promise<boolean> => {
    while (queue.length < n && !eof) {
      checkAbort();
      const { done, value } = await reader.read();
      if (done) eof = true;
      else {
        received += value.byteLength;
        if (received > maxTotal) {
          throw new LimitError(`압축을 푼 크기가 ${formatLimit(maxTotal)} 를 넘어 읽기를 멈췄습니다. 손상되었거나 압축 폭탄으로 의심되는 파일입니다.`);
        }
        queue.push(value);
      }
    }
    return queue.length >= n;
  };

  /** n 바이트를 싱크로 흘리거나 버린다. 스트림이 먼저 끝나면 false. */
  const pipe = async (n: number, sink: EntrySink | null): Promise<boolean> => {
    let remaining = n;
    const emit = sink ? (view: Uint8Array) => sink.write(view) : undefined;
    while (remaining > 0) {
      if (queue.length === 0 && !(await fill(1))) return false;
      const k = queue.drain(remaining, emit);
      remaining -= k;
      consumed += k;
    }
    return true;
  };

  const readMeta = async (size: number): Promise<Uint8Array | null> => {
    if (size > maxMetaSize) throw new TarFormatError(`TAR 메타데이터 엔트리가 너무 큽니다 (${size} bytes).`);
    if (!(await fill(size))) return null;
    const data = queue.take(size);
    consumed += size;
    if (!(await pipe(paddingFor(size), null))) return null;
    return data;
  };

  const result: TarStreamResult = { entries: 0, routed: 0, bytes: 0, truncated: false };
  let pax: Record<string, string> = {};
  let longName: string | null = null;
  let zeroBlocks = 0;
  let firstHeader = true;

  try {
    for (;;) {
      if (!(await fill(BLOCK_SIZE))) {
        // 종료 블록 없이 끝났다면 잘린 아카이브.
        result.truncated = queue.length > 0 || zeroBlocks < 2;
        if (firstHeader && queue.length < BLOCK_SIZE) {
          throw new TarFormatError('TAR 아카이브가 비어 있거나 너무 짧습니다.');
        }
        break;
      }
      const block = queue.take(BLOCK_SIZE);
      consumed += BLOCK_SIZE;

      if (isZeroBlock(block)) {
        zeroBlocks++;
        if (zeroBlocks >= 2) break;
        continue;
      }
      zeroBlocks = 0;

      const header = parseTarHeader(block);
      if (!header.checksumOk) {
        throw new TarFormatError(
          firstHeader
            ? 'TAR 아카이브 형식이 아닙니다. sysdiagnose .tar.gz 파일이 맞는지 확인해 주세요.'
            : `손상된 TAR 헤더를 만났습니다 (오프셋 ${consumed - BLOCK_SIZE}).`,
        );
      }
      firstHeader = false;

      if (header.typeflag === 'x' || header.typeflag === 'g') {
        const data = await readMeta(header.size);
        if (!data) {
          result.truncated = true;
          break;
        }
        if (header.typeflag === 'x') pax = { ...pax, ...parsePaxRecords(data) };
        continue;
      }
      if (header.typeflag === 'L') {
        const data = await readMeta(header.size);
        if (!data) {
          result.truncated = true;
          break;
        }
        longName = decodeLongName(data);
        continue;
      }
      if (header.typeflag === 'K') {
        if (!(await readMeta(header.size))) {
          result.truncated = true;
          break;
        }
        continue;
      }

      const rawName = header.prefix ? `${header.prefix}/${header.name}` : header.name;
      const path = normalizeEntryPath(pax.path ?? longName ?? rawName);
      const paxSize = pax.size !== undefined ? Number(pax.size) : NaN;
      const size = Number.isFinite(paxSize) && paxSize >= 0 ? paxSize : header.size;
      const mtime = pax.mtime !== undefined ? Math.floor(Number(pax.mtime)) : header.mtime;
      pax = {};
      longName = null;

      const meta: TarEntryMeta = { path, size, type: entryType(header.typeflag, path), mtime };
      result.entries++;
      const sink = meta.type === 'file' ? options.route(meta) : null;
      if (sink) result.routed++;
      options.onEntry?.(meta, sink !== null);

      const complete = await pipe(size, sink);
      sink?.close();
      if (!complete || !(await pipe(paddingFor(size), null))) {
        result.truncated = true;
        break;
      }
    }
  } finally {
    result.bytes = consumed;
    if (!eof) {
      // 종료 블록 이후의 레코드 패딩이나 중단된 나머지는 읽지 않는다.
      await reader.cancel().catch(() => undefined);
    }
    reader.releaseLock();
  }
  return result;
}
