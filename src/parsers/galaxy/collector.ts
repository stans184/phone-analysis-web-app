/** Galaxy 로그 파일 → 스캐너 연결 · 결과 수집 (Worker · Vitest 공용) */
import { LineSink } from '../../archive/sinks';
import type { EntrySink } from '../../archive/tarStream';
import type { GalaxySourceKind, SourceFileInfo } from '../common/types';
import { classifyGalaxyPath } from './fileClassifier';
import type { GalaxyInput } from './report';
import { GalaxyScanner, type GalaxyScan } from './scanner';

/** bugreport 한 줄 상한: logcat 에는 수 KB 짜리 줄이 있지만 하드웨어 줄은 짧다. */
const MAX_LINE = 16 * 1024;

function countHits(scan: GalaxyScan): number {
  return (
    scan.props.size +
    scan.battery.size +
    scan.scsi.length +
    scan.blocks.length +
    scan.panels.length +
    scan.sfDisplays.length +
    scan.displayDevices.length +
    scan.cameras.length +
    scan.sensors.length +
    scan.ddrVendor.length +
    [scan.memTotal, scan.statsCapacity, scan.healthCycleCount, scan.healthDesignUah, scan.cameraCount].filter(Boolean).length
  );
}

export class GalaxyCollector {
  readonly sources: SourceFileInfo[] = [];
  readonly warnings: string[] = [];
  private readonly mainScans: GalaxyScan[] = [];
  private readonly boardScans: GalaxyScan[] = [];

  get matched(): number {
    return this.sources.filter((s) => s.status !== 'ignored').length;
  }

  /** kind 를 주면 파일 이름 대신 그 종류로 읽는다 (내용으로 판별한 텍스트 파일). */
  route(path: string, size: number, kind: GalaxySourceKind | null = classifyGalaxyPath(path)): EntrySink | null {
    if (!kind) return null;
    const info: SourceFileInfo = { path, kind, size, lines: 0, hits: 0, status: 'parsed' };
    this.sources.push(info);
    if (kind === 'bugreport' && this.sources.some((s) => s !== info && s.kind === 'bugreport' && s.status !== 'ignored')) {
      info.status = 'ignored';
      info.message = 'bugreport 본문은 하나만 분석합니다.';
      return null;
    }
    const scanner = kind === 'dumpstateBoard' ? GalaxyScanner.board(path) : new GalaxyScanner(path);
    return new LineSink(
      (line, n) => scanner.push(line, n),
      (lines) => {
        const scan = scanner.finish();
        info.lines = lines;
        info.hits = countHits(scan);
        if (kind === 'bugreport' && info.hits === 0) info.message = 'bugreport 섹션 구조를 찾지 못했습니다.';
        (kind === 'bugreport' ? this.mainScans : this.boardScans).push(scan);
      },
      MAX_LINE,
    );
  }

  markLastPartial(message: string): void {
    const last = [...this.sources].reverse().find((s) => s.status === 'parsed');
    if (last) {
      last.status = 'partial';
      last.message = message;
    }
  }

  toInput(meta: Pick<GalaxyInput, 'inputLabel' | 'demo'>): GalaxyInput {
    return { ...meta, sources: this.sources, scans: [...this.mainScans, ...this.boardScans], warnings: this.warnings };
  }
}
