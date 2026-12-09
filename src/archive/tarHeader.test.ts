import { describe, expect, it } from 'vitest';
import { tarHeaderBlock, paxRecord } from '../test-utils/tarBuilder';
import {
  checksumMatches,
  decodeLongName,
  normalizeEntryPath,
  paddingFor,
  parsePaxRecords,
  parseTarHeader,
  readNumeric,
} from './tarHeader';

describe('tarHeader', () => {
  it('ustar 헤더 필드를 읽고 체크섬을 검증한다', () => {
    const block = tarHeaderBlock({ name: 'ioreg/IOService.txt', size: 1234, typeflag: '0', mtime: 1700000000 });
    const header = parseTarHeader(block);
    expect(header).toMatchObject({
      name: 'ioreg/IOService.txt',
      size: 1234,
      mtime: 1700000000,
      typeflag: '0',
      magic: 'ustar',
      checksumOk: true,
    });
  });

  it('체크섬이 틀리면 checksumOk=false', () => {
    const block = tarHeaderBlock({ name: 'a.txt', size: 1, typeflag: '0' });
    block[0] = 'b'.charCodeAt(0);
    expect(checksumMatches(block)).toBe(false);
  });

  it('base-256 크기 필드를 해석한다 (8GiB 초과 파일)', () => {
    const size = 9 * 1024 ** 3;
    const block = tarHeaderBlock({ name: 'huge.bin', size, typeflag: '0' });
    expect(block[124] & 0x80).toBe(0x80);
    expect(readNumeric(block, 124, 12)).toBe(size);
    expect(parseTarHeader(block).checksumOk).toBe(true);
  });

  it('typeflag NUL 은 일반 파일(0)로 취급한다', () => {
    const block = tarHeaderBlock({ name: 'old.txt', size: 0, typeflag: '0' });
    block[156] = 0;
    expect(parseTarHeader(block).typeflag).toBe('0');
  });

  it('PAX 레코드(멀티바이트 UTF-8 포함)를 파싱한다', () => {
    const text = paxRecord('path', 'sysdiagnose/로그/IOService.txt') + paxRecord('size', '42') + paxRecord('mtime', '1700000000.5');
    const records = parsePaxRecords(new TextEncoder().encode(text));
    expect(records).toEqual({ path: 'sysdiagnose/로그/IOService.txt', size: '42', mtime: '1700000000.5' });
  });

  it('GNU LongName 의 NUL 종료를 제거하고 경로를 정규화한다', () => {
    expect(decodeLongName(new TextEncoder().encode('a/b/c.txt\0\0'))).toBe('a/b/c.txt');
    expect(normalizeEntryPath('./././x/y')).toBe('x/y');
    expect(normalizeEntryPath('a\\b')).toBe('a/b');
  });

  it('512 정렬 패딩을 계산한다', () => {
    expect(paddingFor(0)).toBe(0);
    expect(paddingFor(1)).toBe(511);
    expect(paddingFor(512)).toBe(0);
    expect(paddingFor(513)).toBe(511);
  });
});
