/**
 * 스트림 청크를 이어 붙이지 않고 리스트로 보관하는 바이트 큐.
 * - take(n): 정확히 n 바이트를 새 버퍼로 복사 (TAR 헤더 512B 등 작은 단위에만 사용)
 * - drain(n): 최대 n 바이트를 원본 청크의 subarray 뷰로 내보내거나 버림 (복사 없음)
 */
export class ByteQueue {
  private chunks: Uint8Array[] = [];
  private head = 0;
  private size = 0;

  get length(): number {
    return this.size;
  }

  push(chunk: Uint8Array): void {
    if (chunk.byteLength === 0) return;
    this.chunks.push(chunk);
    this.size += chunk.byteLength;
  }

  /** 정확히 n 바이트를 복사해 반환한다. 호출 전에 length >= n 이어야 한다. */
  take(n: number): Uint8Array {
    if (n > this.size) throw new RangeError(`ByteQueue.take(${n}) > length ${this.size}`);
    const out = new Uint8Array(n);
    let written = 0;
    while (written < n) {
      const chunk = this.chunks[0];
      const k = Math.min(chunk.byteLength - this.head, n - written);
      out.set(chunk.subarray(this.head, this.head + k), written);
      written += k;
      this.advance(k);
    }
    return out;
  }

  /**
   * 최대 n 바이트를 소비한다. emit 이 있으면 각 조각을 복사 없이 뷰로 넘긴다.
   * 뷰는 emit 호출 동안에만 유효하다고 가정해야 한다. 실제로 소비한 바이트 수를 반환한다.
   */
  drain(n: number, emit?: (view: Uint8Array) => void): number {
    let done = 0;
    while (done < n && this.chunks.length > 0) {
      const chunk = this.chunks[0];
      const k = Math.min(chunk.byteLength - this.head, n - done);
      if (emit) emit(chunk.subarray(this.head, this.head + k));
      done += k;
      this.advance(k);
    }
    return done;
  }

  private advance(k: number): void {
    this.head += k;
    this.size -= k;
    if (this.head >= this.chunks[0].byteLength) {
      this.chunks.shift();
      this.head = 0;
    }
  }
}
