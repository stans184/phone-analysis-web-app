/**
 * iPhone 파일 경로 → 종류별 스캐너 연결 · 결과 수집.
 * DOM 에 의존하지 않아 Worker 와 Vitest(node) 양쪽에서 그대로 실행된다.
 */
import { BufferSink, LineSink } from '../../archive/sinks';
import type { EntrySink } from '../../archive/tarStream';
import type { SourceFileInfo } from '../common/types';
import { AnalyticsScanner, type AnalyticsResult } from './analytics';
import type { IoregSource } from './extractors/common';
import { classifyPath } from './fileClassifier';
import { isInterestingIoregKey } from './ioreg/keys';
import { IoregScanner } from './ioreg/scanner';
import type { AnalysisInput } from './report';
import { BatteryLogScanner, type BatteryLogResult } from './supplementary/batteryHealthLog';
import { DisksScanner, type DisksResult } from './supplementary/disks';
import { extractPlistBattery, parsePlist, type PlistBatteryResult } from './supplementary/plist';
import { SysctlScanner, type SysctlResult } from './supplementary/sysctl';

const PLIST_LIMIT = 4 * 1024 * 1024;
const SINGLE_KINDS = new Set(['ioDeviceTree', 'ioService', 'sysctl', 'disks']);

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** 파일 경로를 종류별 스캐너에 연결하고 결과를 모은다. */
export class SourceCollector {
  readonly sources: SourceFileInfo[] = [];
  private readonly ioreg: IoregSource[] = [];
  private readonly analytics: AnalyticsResult[] = [];
  private readonly batteryLogs: BatteryLogResult[] = [];
  private readonly plists: PlistBatteryResult[] = [];
  private sysctl: SysctlResult | null = null;
  private disks: DisksResult | null = null;
  readonly warnings: string[] = [];

  get matched(): number {
    return this.sources.filter((s) => s.status !== 'ignored').length;
  }

  route(path: string, size: number): EntrySink | null {
    const kind = classifyPath(path);
    if (!kind) return null;
    const info: SourceFileInfo = { path, kind, size, lines: 0, hits: 0, status: 'parsed' };
    this.sources.push(info);
    if (SINGLE_KINDS.has(kind) && this.sources.some((s) => s !== info && s.kind === kind && s.status !== 'ignored')) {
      info.status = 'ignored';
      info.message = '같은 종류의 파일을 이미 분석해 건너뛰었습니다.';
      return null;
    }

    switch (kind) {
      case 'ioDeviceTree':
      case 'ioService': {
        const scanner = new IoregScanner(isInterestingIoregKey);
        return new LineSink(
          (line, n) => scanner.push(line, n),
          (lines) => {
            info.lines = lines;
            info.hits = scanner.hits.length;
            if (scanner.nodeCount === 0) info.message = 'ioreg 노드 구조를 찾지 못해 키 이름으로만 검색했습니다.';
            this.ioreg.push({ file: path, kind, hits: scanner.hits });
          },
        );
      }
      case 'analytics': {
        const scanner = new AnalyticsScanner(path);
        return new LineSink(
          (line, n) => scanner.push(line, n),
          (lines) => {
            const result = scanner.finish();
            info.lines = lines;
            info.hits = result.samples.length;
            if (result.badLines > 0) info.message = `JSON 이 아닌 줄 ${result.badLines}개는 정규식으로 다시 검색했습니다.`;
            this.analytics.push(result);
          },
        );
      }
      case 'batteryHealth': {
        const scanner = new BatteryLogScanner(path);
        return new LineSink(
          (line, n) => scanner.push(line, n),
          (lines) => {
            info.lines = lines;
            info.hits = scanner.result.samples.length;
            this.batteryLogs.push(scanner.result);
          },
        );
      }
      case 'batteryPlist':
        return new BufferSink(PLIST_LIMIT, (data) => {
          if (!data) {
            info.status = 'error';
            info.message = 'plist 가 너무 커서 건너뛰었습니다.';
            return;
          }
          try {
            const result = extractPlistBattery(path, parsePlist(data));
            info.hits = result.samples.length;
            info.message = result.format === 'binary' ? '바이너리 plist' : undefined;
            this.plists.push(result);
          } catch (e) {
            info.status = 'error';
            info.message = `plist 파싱 실패: ${errorMessage(e)}`;
          }
        });
      case 'sysctl': {
        const scanner = new SysctlScanner(path);
        return new LineSink(
          (line, n) => scanner.push(line, n),
          (lines) => {
            info.lines = lines;
            info.hits = Object.keys(scanner.result.values).length;
            this.sysctl = scanner.result;
          },
        );
      }
      case 'disks': {
        const scanner = new DisksScanner(path);
        return new LineSink(
          (line, n) => scanner.push(line, n),
          (lines) => {
            info.lines = lines;
            info.hits = scanner.result.candidates.length;
            this.disks = scanner.result;
          },
        );
      }
    }
  }

  markLastPartial(): void {
    const last = [...this.sources].reverse().find((s) => s.status === 'parsed');
    if (last) {
      last.status = 'partial';
      last.message = '아카이브가 중간에 끊겨 일부만 읽었습니다.';
    }
  }

  toInput(meta: Pick<AnalysisInput, 'inputLabel' | 'demo' | 'archiveName'>): AnalysisInput {
    return {
      ...meta,
      sources: this.sources,
      ioreg: this.ioreg,
      analytics: this.analytics,
      batteryLogs: this.batteryLogs,
      plists: this.plists,
      sysctl: this.sysctl,
      disks: this.disks,
      warnings: this.warnings,
    };
  }
}

