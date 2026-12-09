export type Compression = 'gzip' | 'none';

/** 파일 앞 2바이트(gzip 매직 1f 8b)로 압축 여부를 판별한다. */
export async function detectCompression(blob: Blob): Promise<Compression> {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  return head.length === 2 && head[0] === 0x1f && head[1] === 0x8b ? 'gzip' : 'none';
}

/** 지나가는 바이트 수를 세는 TransformStream (진행률 계산용). */
export function byteCounter(onBytes: (total: number) => void): TransformStream<Uint8Array, Uint8Array> {
  let total = 0;
  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      onBytes(total);
      controller.enqueue(chunk);
    },
  });
}

/**
 * DecompressionStream 을 Uint8Array 변환 스트림으로 만든다.
 * lib.dom 타입이 BufferSource 기준이라 필요한 캐스트를 이 한곳에만 둔다.
 */
export function decompressor(format: 'gzip' | 'deflate-raw'): ReadableWritablePair<Uint8Array, Uint8Array> {
  return new DecompressionStream(format as CompressionFormat) as unknown as ReadableWritablePair<Uint8Array, Uint8Array>;
}

export function supportsGzipStream(): boolean {
  return typeof DecompressionStream !== 'undefined';
}

/**
 * 아카이브 Blob 을 TAR 바이트 스트림으로 연다.
 * onCompressedBytes 는 원본 파일에서 읽은 바이트 누계를 받는다 (진행률 = 누계 / blob.size).
 */
export async function openTarStream(
  blob: Blob,
  onCompressedBytes: (total: number) => void,
): Promise<{ stream: ReadableStream<Uint8Array>; compression: Compression }> {
  const compression = await detectCompression(blob);
  const counted = blob.stream().pipeThrough(byteCounter(onCompressedBytes));
  if (compression === 'none') return { stream: counted, compression };
  if (!supportsGzipStream()) {
    throw new Error('이 브라우저는 gzip 스트림 해제(DecompressionStream)를 지원하지 않습니다. iOS 16.4 이상 또는 최신 브라우저가 필요합니다.');
  }
  const decompressed = counted.pipeThrough(decompressor('gzip'));
  return { stream: decompressed, compression };
}
