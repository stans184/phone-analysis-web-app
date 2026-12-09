import { forEachLine } from '../../common/lineSplitter';
import { evidenceText } from '../ioreg/scanner';
import type { Evidence } from '../../common/types';

export interface CapacityCandidate {
  bytes: number;
  evidence: Evidence;
  /** 물리 디스크 전체 크기 표기(diskutil '*256.0 GB disk0')인지 */
  wholeDisk: boolean;
}

export interface DisksResult {
  file: string;
  candidates: CapacityCandidate[];
}

const UNIT: Record<string, number> = {
  B: 1,
  K: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  KI: 1024,
  MI: 1024 ** 2,
  GI: 1024 ** 3,
  TI: 1024 ** 4,
  KB: 1e3,
  MB: 1e6,
  GB: 1e9,
  TB: 1e12,
};

/** "238Gi", "256G", "250.7 GB" → 바이트 */
export function parseHumanSize(token: string): number | null {
  const m = /^(\d+(?:\.\d+)?)\s*([KMGT]i?|[KMGT]B|B)$/i.exec(token.trim());
  if (!m) return null;
  const unit = UNIT[m[2].toUpperCase()];
  return unit ? Math.round(Number(m[1]) * unit) : null;
}

// diskutil list: "   0:      GUID_partition_scheme                        *256.0 GB   disk0"
const DISKUTIL_WHOLE = /\*\s*(\d+(?:\.\d+)?)\s*(TB|GB|MB)\s+disk\d+\s*$/i;

/**
 * disks.txt 에서 저장 용량 후보를 찾는다 (형식이 기기마다 달라 최선 노력 방식).
 * - diskutil 형식의 물리 디스크 크기('*256.0 GB disk0')
 * - df 형식: 'Size' 열이 있는 헤더 아래 행의 크기 (APFS 볼륨은 컨테이너 크기를 공유하므로 최대값)
 */
export class DisksScanner {
  readonly result: DisksResult;
  private sizeColumn = -1;
  private blockUnit = 0;

  constructor(file: string) {
    this.result = { file, candidates: [] };
  }

  push(line: string, lineNo: number): void {
    const evidence = (): Evidence => ({ file: this.result.file, line: lineNo, text: evidenceText(line) });

    const whole = DISKUTIL_WHOLE.exec(line);
    if (whole) {
      const bytes = parseHumanSize(`${whole[1]}${whole[2]}`);
      if (bytes) this.result.candidates.push({ bytes, evidence: evidence(), wholeDisk: true });
      return;
    }

    const cols = line.trim().split(/\s+/);
    if (/^filesystem$/i.test(cols[0] ?? '')) {
      this.sizeColumn = cols.findIndex((c) => /^(size|\d+[kK]?-blocks|1024-blocks|512-blocks)$/i.test(c));
      const unitCol = cols[this.sizeColumn] ?? '';
      this.blockUnit = /^512-blocks$/i.test(unitCol) ? 512 : /blocks$/i.test(unitCol) ? 1024 : 0;
      return;
    }
    if (this.sizeColumn < 0 || !cols[0]?.startsWith('/dev/')) return;
    const token = cols[this.sizeColumn];
    if (!token) return;
    const bytes = this.blockUnit && /^\d+$/.test(token) ? Number(token) * this.blockUnit : parseHumanSize(token);
    if (bytes && bytes > 1e9) this.result.candidates.push({ bytes, evidence: evidence(), wholeDisk: false });
  }
}

export function scanDisksText(file: string, text: string): DisksResult {
  const s = new DisksScanner(file);
  forEachLine(text, (l, n) => s.push(l, n));
  return s.result;
}

/** 물리 디스크 표기를 우선하고, 없으면 가장 큰 볼륨 크기. */
export function bestCapacity(result: DisksResult | null): CapacityCandidate | null {
  if (!result || result.candidates.length === 0) return null;
  const whole = result.candidates.filter((c) => c.wholeDisk);
  const pool = whole.length ? whole : result.candidates;
  return pool.reduce((a, b) => (b.bytes > a.bytes ? b : a));
}
