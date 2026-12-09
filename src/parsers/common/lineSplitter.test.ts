import { describe, expect, it } from 'vitest';
import { LineSink } from '../../archive/sinks';
import { createLineSplitter, forEachLine } from './lineSplitter';

describe('lineSplitter', () => {
  it('LF / CRLF 를 모두 줄로 나누고 줄 번호를 1부터 매긴다', () => {
    const lines: [string, number][] = [];
    forEachLine('a\r\nb\nc', (l, n) => lines.push([l, n]));
    expect(lines).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 3],
    ]);
  });

  it('조각 경계에 걸친 줄을 이어 붙인다', () => {
    const lines: string[] = [];
    const s = createLineSplitter((l) => lines.push(l));
    s.push('"Cycle');
    s.push('Count" = 3');
    s.push('12\r');
    s.push('\nnext');
    s.end();
    expect(lines).toEqual(['"CycleCount" = 312', 'next']);
  });

  it('maxLineLength 를 넘는 줄은 앞부분만 남긴다', () => {
    const lines: string[] = [];
    const s = createLineSplitter((l) => lines.push(l), 10);
    s.push('0123456');
    s.push('789ABCDEF\nshort\n');
    s.end();
    expect(lines).toEqual(['0123456789', 'short']);
  });

  it('LineSink 는 청크 경계에서 잘린 UTF-8 한글을 올바르게 복원한다', () => {
    const bytes = new TextEncoder().encode('배터리 상태\n정상\n');
    const lines: string[] = [];
    const sink = new LineSink((l) => lines.push(l));
    for (let i = 0; i < bytes.length; i++) sink.write(bytes.subarray(i, i + 1));
    sink.close();
    expect(lines).toEqual(['배터리 상태', '정상']);
  });
});
