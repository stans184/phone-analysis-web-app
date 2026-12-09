import { describe, expect, it } from 'vitest';
import { ByteQueue } from './byteQueue';

const bytes = (...values: number[]) => new Uint8Array(values);

describe('ByteQueue', () => {
  it('여러 청크에 걸친 take 를 정확히 복사한다', () => {
    const q = new ByteQueue();
    q.push(bytes(1, 2));
    q.push(bytes(3, 4, 5));
    q.push(bytes(6));
    expect(Array.from(q.take(4))).toEqual([1, 2, 3, 4]);
    expect(q.length).toBe(2);
    expect(Array.from(q.take(2))).toEqual([5, 6]);
    expect(q.length).toBe(0);
  });

  it('drain 은 복사 없이 원본 청크의 뷰를 넘긴다', () => {
    const q = new ByteQueue();
    const a = bytes(1, 2, 3);
    q.push(a);
    q.push(bytes(4, 5));
    const views: Uint8Array[] = [];
    expect(q.drain(4, (v) => views.push(v))).toBe(4);
    expect(views[0].buffer).toBe(a.buffer);
    expect(views.map((v) => Array.from(v))).toEqual([[1, 2, 3], [4]]);
    expect(q.length).toBe(1);
  });

  it('drain 은 가진 것보다 많이 요청하면 있는 만큼만 소비한다', () => {
    const q = new ByteQueue();
    q.push(bytes(1, 2));
    expect(q.drain(10)).toBe(2);
    expect(q.length).toBe(0);
  });

  it('빈 청크는 무시하고, 부족한 take 는 에러를 던진다', () => {
    const q = new ByteQueue();
    q.push(new Uint8Array(0));
    expect(q.length).toBe(0);
    expect(() => q.take(1)).toThrow(RangeError);
  });
});
