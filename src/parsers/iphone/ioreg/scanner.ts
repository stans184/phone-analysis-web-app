import { forEachLine } from '../../common/lineSplitter';
import { scrubNetworkIds } from '../../common/privacy';

/** 관심 키가 있는 속성 줄 하나 */
export interface IoregHit {
  key: string;
  /** '=' 오른쪽 원문 값 */
  raw: string;
  line: number;
  /** 근거 표시용 원문 줄 (트리 기호 제거, 길이 제한) */
  text: string;
  nodeName: string | null;
  className: string | null;
  /** 'Root › D94AP › product' 형태 */
  nodePath: string;
  /** 노드가 시작된 줄 번호 (이름이 같은 형제 노드를 구분할 때 쓴다) */
  nodeLine: number | null;
}

/** 관심 노드 (이름·클래스로 부품을 인식할 때 쓴다) */
export interface IoregNode {
  name: string;
  className: string;
  line: number;
  text: string;
  nodePath: string;
}

const MAX_NODES = 300;

interface NodeFrame {
  name: string;
  className: string;
  depth: number;
  line: number;
}

// "  | +-o AppleSmartBattery  <class AppleSmartBattery, id 0x1000002a1, registered, ...>"
const NODE_LINE = /^([ |]*)\+-o (.+?)  <class ([^,>\s]+)/;
// '    |   "CycleCount" = 312'
const PROPERTY_LINE = /^[ |]*"((?:[^"\\]|\\.)*)" = (.*)$/;

export const EVIDENCE_MAX = 400;

export function evidenceText(line: string): string {
  const text = scrubNetworkIds(line.replace(/^[ |]+/, '').trimEnd());
  return text.length > EVIDENCE_MAX ? `${text.slice(0, EVIDENCE_MAX)}…` : text;
}

/**
 * ioreg 출력(IODeviceTree.txt / IOService.txt)을 한 줄씩 읽는 스캐너.
 * 노드 스택으로 현재 위치(클래스·경로)를 추적하고, 관심 키가 있는 줄만 보관한다.
 * 노드 구조를 못 찾은 줄도 키가 맞으면 nodeName=null 로 보관한다 (포맷 변화 대비 폴백).
 */
export class IoregScanner {
  readonly hits: IoregHit[] = [];
  readonly nodes: IoregNode[] = [];
  nodeCount = 0;
  private readonly stack: NodeFrame[] = [];
  private readonly match: (key: string) => boolean;
  private readonly matchNode: ((name: string, className: string) => boolean) | null;

  constructor(match: (key: string) => boolean, matchNode: ((name: string, className: string) => boolean) | null = null) {
    this.match = match;
    this.matchNode = matchNode;
  }

  push(line: string, lineNo: number): void {
    const node = NODE_LINE.exec(line);
    if (node) {
      const depth = Math.floor(node[1].length / 2);
      while (this.stack.length && this.stack[this.stack.length - 1].depth >= depth) this.stack.pop();
      const name = node[2].trim();
      this.stack.push({ name, className: node[3], depth, line: lineNo });
      this.nodeCount++;
      if (this.matchNode && this.nodes.length < MAX_NODES && this.matchNode(name, node[3])) {
        this.nodes.push({ name, className: node[3], line: lineNo, text: evidenceText(line), nodePath: this.stack.map((f) => f.name).join(' › ') });
      }
      return;
    }
    // 빠른 거르기: 속성 줄은 반드시 '"' 와 ' = ' 를 포함한다.
    if (line.indexOf('" = ') === -1) return;
    const prop = PROPERTY_LINE.exec(line);
    if (!prop) return;
    const key = prop[1];
    if (!this.match(key)) return;
    const top = this.stack[this.stack.length - 1];
    this.hits.push({
      key,
      raw: prop[2],
      line: lineNo,
      text: evidenceText(line),
      nodeName: top?.name ?? null,
      className: top?.className ?? null,
      nodePath: this.stack.map((f) => f.name).join(' › '),
      nodeLine: top?.line ?? null,
    });
  }
}

export function scanIoregText(
  text: string,
  match: (key: string) => boolean,
  matchNode: ((name: string, className: string) => boolean) | null = null,
): IoregScanner {
  const scanner = new IoregScanner(match, matchNode);
  forEachLine(text, (line, n) => scanner.push(line, n));
  return scanner;
}
