import { describe, expect, it } from 'vitest';
import { buildZip } from '../test-utils/zipBuilder';
import { isZipSignature, openZipEntry, readZipDirectory, ZipFormatError } from './zip';

const text = (s: ReadableStream<Uint8Array>) => new Response(s).text();
const blobOf = (bytes: Uint8Array) => new Blob([bytes as BlobPart]);

describe('ZIP 리더', () => {
  const long = 'dumpsys battery\n'.repeat(5000);

  it('deflate · stored · 데이터 디스크립터 항목을 목록으로 읽고 풀어낸다', async () => {
    const { bytes } = buildZip([
      { name: 'version.txt', data: '2.0', method: 0 },
      { name: 'bugreport-x.txt', data: long, descriptor: true },
      { name: 'FS/한글 경로/파일.txt', data: 'utf8 이름' },
    ]);
    const blob = blobOf(bytes);
    const entries = await readZipDirectory(blob);
    expect(entries.map((e) => e.name)).toEqual(['version.txt', 'bugreport-x.txt', 'FS/한글 경로/파일.txt']);
    expect(entries[1].uncompressedSize).toBe(long.length);
    expect(entries[1].compressedSize).toBeLessThan(long.length / 10);
    expect(await text(await openZipEntry(blob, entries[0]))).toBe('2.0');
    expect(await text(await openZipEntry(blob, entries[1]))).toBe(long);
    expect(await text(await openZipEntry(blob, entries[2]))).toBe('utf8 이름');
  });

  it('ZIP64 레코드(4GB 이상 bugreport 형식)를 따라간다', async () => {
    const { bytes } = buildZip([{ name: 'bugreport-x.txt', data: long }, { name: 'b.txt', data: 'b', method: 0 }], { zip64: true });
    const blob = blobOf(bytes);
    const entries = await readZipDirectory(blob);
    expect(entries).toHaveLength(2);
    expect(await text(await openZipEntry(blob, entries[0]))).toBe(long);
    expect(await text(await openZipEntry(blob, entries[1]))).toBe('b');
  });

  it('진행률 콜백은 압축 바이트 누계를 받는다', async () => {
    const { bytes } = buildZip([{ name: 'a.txt', data: long }]);
    const blob = blobOf(bytes);
    const [entry] = await readZipDirectory(blob);
    let last = 0;
    await text(await openZipEntry(blob, entry, (n) => (last = n)));
    expect(last).toBe(entry.compressedSize);
  });

  it('끝이 잘린 ZIP 은 이유를 알려 준다', async () => {
    const { bytes } = buildZip([{ name: 'a.txt', data: long }]);
    await expect(readZipDirectory(blobOf(bytes.slice(0, bytes.length - 30)))).rejects.toThrow(ZipFormatError);
    await expect(readZipDirectory(blobOf(bytes.slice(0, bytes.length - 30)))).rejects.toThrow('끝까지 받아지지 않았거나');
  });

  it('암호화 항목은 열지 않는다', async () => {
    const { bytes } = buildZip([{ name: 'a.txt', data: 'secret', method: 0, encrypted: true }]);
    const blob = blobOf(bytes);
    const [entry] = await readZipDirectory(blob);
    await expect(openZipEntry(blob, entry)).rejects.toThrow('암호화된 ZIP');
  });

  it('ZIP 서명 판별', () => {
    expect(isZipSignature(new Uint8Array([0x50, 0x4b, 3, 4]))).toBe(true);
    expect(isZipSignature(new Uint8Array([0x50, 0x4b, 5, 6]))).toBe(true);
    expect(isZipSignature(new Uint8Array([0x1f, 0x8b, 8, 0]))).toBe(false);
  });
});
