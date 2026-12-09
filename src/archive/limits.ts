/**
 * 압축 폭탄(zip/gzip bomb) 방어 상한.
 *
 * 메모리는 줄 길이·버퍼 상한으로 이미 묶여 있지만, 해제할 바이트 수에는 끝이 없어
 * 작게 압축된 거대한 데이터가 들어오면 CPU 를 끝없이 쓴다. 아래 값을 넘으면 읽기를 멈춘다.
 * 실제 sysdiagnose 는 해제 후 수백 MB~수 GB, Galaxy bugreport 본문은 수백 MB 안팎이다.
 */
import type { EntrySink } from './tarStream';

const MiB = 1024 * 1024;
const GiB = 1024 * MiB;

/** sysdiagnose TAR 를 풀어 지나가는 바이트 총량 */
export const MAX_TAR_BYTES = 8 * GiB;
/** TAR · 폴더에서 고른 파일 하나를 스캐너로 넘기는 상한 (그 뒤는 버리고 '일부만 읽음' 표시) */
export const MAX_ROUTED_ENTRY_BYTES = 256 * MiB;
/** ZIP 본문(bugreport) 해제 상한 */
export const MAX_ZIP_BODY_BYTES = 2 * GiB;
/** ZIP 보조 항목(dumpstate_board 등) 해제 상한 */
export const MAX_ZIP_SIDE_BYTES = 64 * MiB;

export function formatLimit(bytes: number): string {
  return bytes >= GiB ? `${bytes / GiB}GB` : `${Math.round(bytes / MiB)}MB`;
}

export class LimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LimitError';
  }
}

/** 상한까지만 안쪽 싱크로 넘기고, 넘치면 나머지를 버린 뒤 onTruncate 를 한 번 부른다. */
export class CappedSink implements EntrySink {
  private written = 0;
  private cut = false;
  private readonly inner: EntrySink;
  private readonly limit: number;
  private readonly onTruncate: () => void;

  constructor(inner: EntrySink, limit: number, onTruncate: () => void) {
    this.inner = inner;
    this.limit = limit;
    this.onTruncate = onTruncate;
  }

  write(chunk: Uint8Array): void {
    if (this.cut) return;
    const room = this.limit - this.written;
    if (chunk.byteLength <= room) {
      this.written += chunk.byteLength;
      this.inner.write(chunk);
      return;
    }
    if (room > 0) this.inner.write(chunk.subarray(0, room));
    this.written = this.limit;
    this.cut = true;
    this.onTruncate();
  }

  close(): void {
    this.inner.close();
  }
}

/** 지나가는 바이트가 limit 을 넘으면 스트림을 LimitError 로 끝내는 TransformStream */
export function byteLimit(limit: number, message: () => string): TransformStream<Uint8Array, Uint8Array> {
  let total = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > limit) {
        controller.error(new LimitError(message()));
        return;
      }
      controller.enqueue(chunk);
    },
  });
}
