import { describe, expect, it } from 'vitest';
import {
  bytesToUintLE,
  decodePrintable,
  ioFind,
  ioToIdentifier,
  ioToNumber,
  ioToString,
  ioToStrings,
  parseIOValue,
} from './valueParser';

describe('parseIOValue', () => {
  it('OSString / 숫자 / 16진 숫자 / 불리언', () => {
    expect(parseIOValue('"APPLE SSD AP0256Z"')).toEqual({ kind: 'string', value: 'APPLE SSD AP0256Z' });
    expect(parseIOValue('312')).toMatchObject({ kind: 'number', value: 312 });
    expect(parseIOValue('0x1f')).toMatchObject({ kind: 'number', value: 31 });
    expect(parseIOValue('-5')).toMatchObject({ kind: 'number', value: -5 });
    expect(parseIOValue('Yes')).toEqual({ kind: 'bool', value: true });
    expect(parseIOValue('No')).toEqual({ kind: 'bool', value: false });
  });

  it('<"문자열"> 데이터와 다중 문자열 데이터', () => {
    expect(ioToString(parseIOValue('<"iPhone17,2">'))).toBe('iPhone17,2');
    expect(ioToStrings(parseIOValue('<"D94AP","iPhone17,2","AppleARM">'))).toEqual(['D94AP', 'iPhone17,2', 'AppleARM']);
  });

  it('hex 데이터: NUL 로 채운 ASCII 는 문자열로, 숫자는 리틀엔디언으로', () => {
    const vendor = parseIOValue('<534b2068796e69780000000000000000>');
    expect(ioToString(vendor)).toBe('SK hynix');
    expect(ioToNumber(parseIOValue('<06000000>'))).toBe(6);
    expect(ioToNumber(parseIOValue('<0000000002000000>'))).toBe(8 * 1024 ** 3);
  });

  it('출력 불가 바이너리는 문자열이 아니라 hex 식별자로', () => {
    const v = parseIOValue('<0e2a3b4c>');
    expect(ioToString(v)).toBeNull();
    expect(ioToIdentifier(v)).toBe('0E2A3B4C');
  });

  it('중첩 딕셔너리 / 배열 (ioreg 의 공백 없는 = 표기)', () => {
    const v = parseIOValue(
      '{"StateOfCharge"=76,"Serial"="F5D4281Q7XK1M9QAJ","Qmax"=(4210,4198),"LifetimeData"={"UpdateTime"=1796083200}}',
    );
    expect(v.kind).toBe('dict');
    if (v.kind !== 'dict') return;
    expect(ioToString(v.entries.Serial)).toBe('F5D4281Q7XK1M9QAJ');
    expect(v.entries.Qmax).toMatchObject({ kind: 'array' });
    const found = ioFind(v, (k) => k === 'UpdateTime');
    expect(found).toHaveLength(1);
    expect(found[0].path).toEqual(['LifetimeData', 'UpdateTime']);
    expect(ioToNumber(found[0].value)).toBe(1796083200);
  });

  it('공백으로 패딩된 문자열과 이스케이프된 따옴표', () => {
    const v = parseIOValue('{"vendor-name"="Kioxia          ","note"="say \\"hi\\""}');
    if (v.kind !== 'dict') throw new Error('dict 아님');
    expect(ioToString(v.entries['vendor-name'])?.trim()).toBe('Kioxia');
    expect(ioToString(v.entries.note)).toBe('say "hi"');
  });

  it('잘린 값이나 알 수 없는 형식은 raw 로 보존한다', () => {
    expect(parseIOValue('{"a"=1,"b"=')).toEqual({ kind: 'raw', value: '{"a"=1,"b"=' });
    expect(parseIOValue('<"unterminated')).toMatchObject({ kind: 'raw' });
    expect(parseIOValue('SomeIdentifier')).toEqual({ kind: 'raw', value: 'SomeIdentifier' });
  });

  it('보조 함수', () => {
    expect(decodePrintable(new Uint8Array([0x41, 0x42, 0, 0]))).toBe('AB');
    expect(decodePrintable(new Uint8Array([0x41, 0x01]))).toBeNull();
    expect(bytesToUintLE(new Uint8Array(9))).toBeNull();
  });
});
