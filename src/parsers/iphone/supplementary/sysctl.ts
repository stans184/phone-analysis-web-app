import { forEachLine } from '../../common/lineSplitter';
import { evidenceText } from '../ioreg/scanner';
import type { Evidence } from '../../common/types';

const WANTED = new Set([
  'hw.machine',
  'hw.model',
  'hw.memsize',
  'hw.ncpu',
  'hw.physicalcpu',
  'hw.nperflevels',
  'hw.perflevel0.physicalcpu',
  'hw.perflevel1.physicalcpu',
  'hw.perflevel0.name',
  'hw.perflevel1.name',
  'kern.osversion',
  'kern.osproductversion',
  'kern.osrelease',
  'kern.version',
]);

export interface SysctlEntry {
  value: string;
  evidence: Evidence;
}

export interface SysctlResult {
  file: string;
  values: Record<string, SysctlEntry>;
}

// "hw.machine: iPhone17,2" 또는 "hw.machine = iPhone17,2"
const LINE = /^\s*([a-z][\w.]*\w)\s*[:=]\s*(.*?)\s*$/;

export class SysctlScanner {
  readonly result: SysctlResult;
  constructor(file: string) {
    this.result = { file, values: {} };
  }

  push(line: string, lineNo: number): void {
    const m = LINE.exec(line);
    if (!m || !WANTED.has(m[1]) || this.result.values[m[1]]) return;
    this.result.values[m[1]] = {
      value: m[2],
      evidence: { file: this.result.file, line: lineNo, text: evidenceText(line) },
    };
  }
}

export function scanSysctlText(file: string, text: string): SysctlResult {
  const s = new SysctlScanner(file);
  forEachLine(text, (l, n) => s.push(l, n));
  return s.result;
}
