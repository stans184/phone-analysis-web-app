import { createLineSplitter, type LineHandler, type LineSplitter } from '../parsers/common/lineSplitter';
import type { EntrySink } from './tarStream';

/** 바이트 → UTF-8 텍스트 → 줄 단위로 흘려보내는 싱크. 파일 전체를 문자열로 들고 있지 않는다. */
export class LineSink implements EntrySink {
  private readonly decoder = new TextDecoder('utf-8');
  private readonly splitter: LineSplitter;
  private readonly onClose?: (lines: number) => void;
  private closed = false;

  constructor(onLine: LineHandler, onClose?: (lines: number) => void, maxLineLength?: number) {
    this.splitter = createLineSplitter(onLine, maxLineLength);
    this.onClose = onClose;
  }

  write(chunk: Uint8Array): void {
    this.splitter.push(this.decoder.decode(chunk, { stream: true }));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.splitter.push(this.decoder.decode());
    this.splitter.end();
    this.onClose?.(this.splitter.lines);
  }
}

/** 파일 앞부분만 상한까지 모으고 나머지는 버리는 싱크 (패닉 로그처럼 앞쪽에 필요한 내용이 있는 파일). */
export class HeadSink implements EntrySink {
  private parts: Uint8Array[] = [];
  private size = 0;
  private truncated = false;
  private closed = false;
  private readonly limit: number;
  private readonly onDone: (data: Uint8Array, truncated: boolean) => void;

  constructor(limit: number, onDone: (data: Uint8Array, truncated: boolean) => void) {
    this.limit = limit;
    this.onDone = onDone;
  }

  write(chunk: Uint8Array): void {
    const room = this.limit - this.size;
    if (room <= 0) {
      this.truncated = true;
      return;
    }
    const part = chunk.byteLength > room ? chunk.slice(0, room) : chunk.slice();
    if (chunk.byteLength > room) this.truncated = true;
    this.parts.push(part);
    this.size += part.byteLength;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    const out = new Uint8Array(this.size);
    let offset = 0;
    for (const p of this.parts) {
      out.set(p, offset);
      offset += p.byteLength;
    }
    this.parts = [];
    this.onDone(out, this.truncated);
  }
}

/** 작은 바이너리 파일(plist 등)을 상한 안에서 모으는 싱크. 상한을 넘으면 null 을 전달한다. */
export class BufferSink implements EntrySink {
  private parts: Uint8Array[] = [];
  private size = 0;
  private overflow = false;
  private readonly limit: number;
  private readonly onDone: (data: Uint8Array | null) => void;

  constructor(limit: number, onDone: (data: Uint8Array | null) => void) {
    this.limit = limit;
    this.onDone = onDone;
  }

  write(chunk: Uint8Array): void {
    if (this.overflow) return;
    if (this.size + chunk.byteLength > this.limit) {
      this.overflow = true;
      this.parts = [];
      return;
    }
    this.parts.push(chunk.slice());
    this.size += chunk.byteLength;
  }

  close(): void {
    if (this.overflow) {
      this.onDone(null);
      return;
    }
    const out = new Uint8Array(this.size);
    let offset = 0;
    for (const part of this.parts) {
      out.set(part, offset);
      offset += part.byteLength;
    }
    this.parts = [];
    this.onDone(out);
  }
}

/** ReadableStream 전체를 싱크로 흘려보낸다 (폴더/개별 파일 업로드 경로). */
export async function pumpStream(
  stream: ReadableStream<Uint8Array>,
  sink: EntrySink,
  onBytes?: (n: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const reader = stream.getReader();
  try {
    for (;;) {
      if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      sink.write(value);
      onBytes?.(value.byteLength);
    }
  } finally {
    sink.close();
    reader.releaseLock();
  }
}
