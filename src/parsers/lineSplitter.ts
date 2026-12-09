/**
 * 텍스트 조각을 받아 줄 단위로 콜백하는 분할기 (순수 로직, 스트리밍).
 * - \n / \r\n 모두 처리
 * - 한 줄이 maxLineLength 를 넘으면 앞부분만 남기고 나머지는 버린다 (거대한 hex 블롭 대비)
 * - 줄 번호는 1부터
 */
export type LineHandler = (line: string, lineNo: number) => void;

export const DEFAULT_MAX_LINE_LENGTH = 64 * 1024;

export interface LineSplitter {
  push(text: string): void;
  end(): void;
  readonly lines: number;
}

export function createLineSplitter(onLine: LineHandler, maxLineLength = DEFAULT_MAX_LINE_LENGTH): LineSplitter {
  let carry = '';
  let lineNo = 0;

  const append = (piece: string) => {
    if (carry.length >= maxLineLength) return;
    carry += piece.length + carry.length > maxLineLength ? piece.slice(0, maxLineLength - carry.length) : piece;
  };

  const emit = () => {
    lineNo++;
    const line = carry.endsWith('\r') ? carry.slice(0, -1) : carry;
    carry = '';
    onLine(line, lineNo);
  };

  return {
    push(text: string) {
      let start = 0;
      for (;;) {
        const nl = text.indexOf('\n', start);
        if (nl === -1) {
          if (start < text.length) append(text.slice(start));
          return;
        }
        append(text.slice(start, nl));
        emit();
        start = nl + 1;
      }
    },
    end() {
      if (carry.length > 0) emit();
    },
    get lines() {
      return lineNo;
    },
  };
}

/** 문자열 전체를 줄 단위로 처리하는 편의 함수 (테스트·데모용). */
export function forEachLine(text: string, onLine: LineHandler, maxLineLength?: number): number {
  const splitter = createLineSplitter(onLine, maxLineLength);
  splitter.push(text);
  splitter.end();
  return splitter.lines;
}
