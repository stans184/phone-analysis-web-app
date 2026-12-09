import { describe, expect, it } from 'vitest';
import { buildTar, chunkedStream, gzipBytes, type TarEntryInput } from '../test-utils/tarBuilder';
import { openTarStream } from './openArchive';
import { streamTar, TarFormatError, type EntrySink, type TarEntryMeta } from './tarStream';

const decoder = new TextDecoder();

/** 받은 바이트를 모으는 테스트 싱크 */
function collectingSink(store: Map<string, Uint8Array[]>, path: string): EntrySink {
  const parts: Uint8Array[] = [];
  store.set(path, parts);
  return {
    write: (chunk) => parts.push(chunk.slice()),
    close: () => undefined,
  };
}

function joined(parts: Uint8Array[] | undefined): string {
  if (!parts) return '<none>';
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return decoder.decode(out);
}

async function run(data: Uint8Array, select: (meta: TarEntryMeta) => boolean, sizes: number[] | ((i: number) => number) = [65536]) {
  const store = new Map<string, Uint8Array[]>();
  const seen: TarEntryMeta[] = [];
  const result = await streamTar(chunkedStream(data, sizes), {
    route: (meta) => (select(meta) ? collectingSink(store, meta.path) : null),
    onEntry: (meta) => seen.push(meta),
  });
  return { store, seen, result };
}

const big = 'X'.repeat(5 * 1024 * 1024);
const sample: TarEntryInput[] = [
  { path: 'sysdiagnose_2026/', type: 'directory' },
  { path: 'sysdiagnose_2026/ioreg/IODeviceTree.txt', data: '+-o Root  <class IORegistryEntry>\n  "model" = <"iPhone17,2">\n' },
  { path: 'sysdiagnose_2026/system_logs.logarchive/00/big.tracev3', data: big },
  { path: 'sysdiagnose_2026/ioreg/IOService.txt', data: 'battery 한글 ✓\n'.repeat(300) },
  { path: 'sysdiagnose_2026/link', type: 'symlink', linkname: 'ioreg' },
];
const isTarget = (m: TarEntryMeta) => m.path.endsWith('.txt');

describe('streamTar', () => {
  it('대상 엔트리만 싱크로 보내고 나머지는 건너뛴다', async () => {
    const { store, seen, result } = await run(buildTar(sample), isTarget);
    expect(result).toMatchObject({ entries: 5, routed: 2, truncated: false });
    expect([...store.keys()]).toEqual(['sysdiagnose_2026/ioreg/IODeviceTree.txt', 'sysdiagnose_2026/ioreg/IOService.txt']);
    expect(joined(store.get('sysdiagnose_2026/ioreg/IOService.txt'))).toBe('battery 한글 ✓\n'.repeat(300));
    expect(seen.map((m) => m.type)).toEqual(['directory', 'file', 'file', 'file', 'symlink']);
    expect(seen[2].size).toBe(big.length);
  });

  it.each([
    ['1바이트', [1]],
    ['7바이트', [7]],
    ['511바이트', [511]],
    ['512바이트', [512]],
    ['513바이트', [513]],
    ['불규칙', [3, 1000, 1, 4096, 511, 77777]],
  ])('청크 경계가 %s 단위여도 결과가 같다', async (_label, sizes) => {
    const small = sample.filter((e) => e.data !== big);
    const { store, result } = await run(buildTar(small), isTarget, sizes);
    expect(result.truncated).toBe(false);
    expect(joined(store.get('sysdiagnose_2026/ioreg/IODeviceTree.txt'))).toContain('"model" = <"iPhone17,2">');
    expect(joined(store.get('sysdiagnose_2026/ioreg/IOService.txt'))).toBe('battery 한글 ✓\n'.repeat(300));
  });

  it('의사 난수 청크 크기로도 큰 엔트리를 건너뛴 뒤 정확히 읽는다', async () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return 1 + (seed % 20000);
    };
    const { store } = await run(buildTar(sample), isTarget, () => rand());
    expect(joined(store.get('sysdiagnose_2026/ioreg/IOService.txt')).length).toBe('battery 한글 ✓\n'.repeat(300).length);
  });

  it.each(['pax', 'gnu', 'prefix'] as const)('100바이트를 넘는 긴 경로(%s 방식)를 복원한다', async (mode) => {
    const longPath = `sysdiagnose_2026.12.01_09-00-00+0900_iPhone-OS_iPhone_23C55/${'deep/'.repeat(20)}crashes_and_spins/Analytics-2026-12-01-090000.ips.ca.synced`;
    const data = buildTar([{ path: longPath, data: '{"a":1}\n' }], { longNames: mode });
    const { store } = await run(data, () => true);
    expect([...store.keys()]).toEqual([longPath]);
    expect(joined(store.get(longPath))).toBe('{"a":1}\n');
  });

  it('base-256 으로 인코딩된 크기 필드를 처리한다', async () => {
    const { store } = await run(buildTar([{ path: 'a/sysctl.txt', data: 'hw.machine: iPhone17,2\n' }], { base256Size: true }), () => true);
    expect(joined(store.get('a/sysctl.txt'))).toBe('hw.machine: iPhone17,2\n');
  });

  it('데이터 중간에서 잘린 아카이브는 truncated 로 표시하고 받은 만큼 넘긴다', async () => {
    const full = buildTar([{ path: 'x/IOService.txt', data: 'line\n'.repeat(1000) }]);
    const cut = full.slice(0, 512 + 2000);
    const closed: string[] = [];
    const store = new Map<string, Uint8Array[]>();
    const result = await streamTar(chunkedStream(cut, [700]), {
      route: (meta) => {
        const sink = collectingSink(store, meta.path);
        return { write: sink.write, close: () => closed.push(meta.path) };
      },
    });
    expect(result.truncated).toBe(true);
    expect(closed).toEqual(['x/IOService.txt']);
    expect(joined(store.get('x/IOService.txt')).length).toBe(2000);
  });

  it('TAR 가 아닌 입력은 TarFormatError', async () => {
    const junk = new Uint8Array(4096).map((_, i) => (i * 37 + 11) % 251);
    await expect(run(junk, () => true)).rejects.toBeInstanceOf(TarFormatError);
  });

  it('AbortSignal 로 중단할 수 있다', async () => {
    const controller = new AbortController();
    controller.abort(new DOMException('사용자 취소', 'AbortError'));
    await expect(
      streamTar(chunkedStream(buildTar(sample), [1024]), { route: () => null, signal: controller.signal }),
    ).rejects.toThrow('사용자 취소');
  });

  it('gzip 아카이브를 DecompressionStream 으로 스트리밍 해제한다', async () => {
    const gz = await gzipBytes(buildTar(sample));
    const file = new File([gz as BlobPart], 'sysdiagnose.tar.gz');
    let lastCompressed = 0;
    const { stream, compression } = await openTarStream(file, (n) => (lastCompressed = n));
    const store = new Map<string, Uint8Array[]>();
    const result = await streamTar(stream, { route: (m) => (isTarget(m) ? collectingSink(store, m.path) : null) });
    expect(compression).toBe('gzip');
    expect(result.truncated).toBe(false);
    expect(store.size).toBe(2);
    expect(lastCompressed).toBeGreaterThan(0);
    expect(lastCompressed).toBeLessThanOrEqual(gz.length);
  });

  it('압축되지 않은 .tar 도 그대로 처리한다', async () => {
    const file = new File([buildTar(sample.slice(0, 2)) as BlobPart], 'plain.tar');
    const { stream, compression } = await openTarStream(file, () => undefined);
    const { routed } = await streamTar(stream, { route: (m) => (isTarget(m) ? { write() {}, close() {} } : null) });
    expect(compression).toBe('none');
    expect(routed).toBe(1);
  });
});
