/**
 * 분석 파이프라인: 파일/아카이브 → 싱크 → 스캐너 → buildReport.
 * DOM 에 의존하지 않아 Worker 와 Vitest(node) 양쪽에서 그대로 실행된다.
 */
import { openTarStream } from '../archive/openArchive';
import { BufferSink, LineSink, pumpStream } from '../archive/sinks';
import { streamTar, TarFormatError, type EntrySink } from '../archive/tarStream';
import { AnalyticsScanner, type AnalyticsResult } from '../parsers/analytics';
import type { IoregSource } from '../parsers/extractors/common';
import { classifyPath } from '../parsers/fileClassifier';
import { isInterestingIoregKey } from '../parsers/ioreg/keys';
import { IoregScanner } from '../parsers/ioreg/scanner';
import { buildReport, type AnalysisInput } from '../parsers/report';
import { BatteryLogScanner, type BatteryLogResult } from '../parsers/supplementary/batteryHealthLog';
import { DisksScanner, type DisksResult } from '../parsers/supplementary/disks';
import { extractPlistBattery, parsePlist, type PlistBatteryResult } from '../parsers/supplementary/plist';
import { SysctlScanner, type SysctlResult } from '../parsers/supplementary/sysctl';
import type { HardwareReport, SourceFileInfo } from '../parsers/types';

export interface AnalyzeProgress {
  phase: 'reading' | 'analyzing';
  bytesRead: number;
  totalBytes: number;
  entries: number;
  matched: number;
  current: string | null;
}

export type ProgressHandler = (progress: AnalyzeProgress) => void;

export interface InputFile {
  path: string;
  blob: Blob;
}

const PLIST_LIMIT = 4 * 1024 * 1024;
const SINGLE_KINDS = new Set(['ioDeviceTree', 'ioService', 'sysctl', 'disks']);

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError';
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

/** sysdiagnose .tar.gz / .tar 를 스트리밍으로 분석한다. */
export async function analyzeArchive(
  file: Blob,
  name: string,
  onProgress: ProgressHandler,
  signal?: AbortSignal,
): Promise<HardwareReport> {
  const collector = new SourceCollector();
  const progress: AnalyzeProgress = { phase: 'reading', bytesRead: 0, totalBytes: file.size, entries: 0, matched: 0, current: null };
  const emit = () => onProgress({ ...progress, matched: collector.matched });
  let rootDir: string | undefined;

  const { stream } = await openTarStream(file, (n) => {
    progress.bytesRead = n;
    emit();
  });

  try {
    const result = await streamTar(stream, {
      route: (meta) => collector.route(meta.path, meta.size),
      onEntry: (meta) => {
        progress.entries++;
        progress.current = meta.path;
        rootDir ??= meta.path.split('/')[0];
        emit();
      },
      signal,
    });
    if (result.truncated) {
      collector.markLastPartial();
      collector.warnings.push('아카이브가 끝까지 읽히지 않았습니다(파일이 잘렸을 수 있음). 읽은 부분까지만 분석했습니다.');
    }
  } catch (e) {
    if (isAbort(e)) throw e;
    if (collector.matched === 0) {
      if (e instanceof TarFormatError) throw e;
      throw new Error(`아카이브 압축 해제에 실패했습니다: ${errorMessage(e)}`);
    }
    collector.markLastPartial();
    collector.warnings.push(`아카이브를 읽다가 오류가 나서 일부만 분석했습니다: ${errorMessage(e)}`);
  }

  progress.phase = 'analyzing';
  progress.bytesRead = file.size;
  emit();
  const archiveName = rootDir && /sysdiagnose/i.test(rootDir) ? rootDir : name;
  return buildReport(collector.toInput({ inputLabel: name, archiveName }));
}

/** 압축을 푼 폴더 또는 개별 파일들을 분석한다. */
export async function analyzeFiles(
  files: InputFile[],
  label: string,
  onProgress: ProgressHandler,
  options: { demo?: boolean; signal?: AbortSignal } = {},
): Promise<HardwareReport> {
  const collector = new SourceCollector();
  const progress: AnalyzeProgress = {
    phase: 'reading',
    bytesRead: 0,
    totalBytes: files.reduce((n, f) => n + f.blob.size, 0),
    entries: 0,
    matched: 0,
    current: null,
  };
  const emit = () => onProgress({ ...progress, matched: collector.matched });

  for (const file of files) {
    progress.entries++;
    progress.current = file.path;
    const sink = collector.route(file.path, file.blob.size);
    if (!sink) {
      progress.bytesRead += file.blob.size;
      emit();
      continue;
    }
    emit();
    await pumpStream(
      file.blob.stream(),
      sink,
      (n) => {
        progress.bytesRead += n;
        emit();
      },
      options.signal,
    );
  }

  progress.phase = 'analyzing';
  emit();
  const sysdiagnoseRoot = files.map((f) => f.path.split('/')[0]).find((p) => /sysdiagnose/i.test(p));
  return buildReport(collector.toInput({ inputLabel: label, demo: options.demo, archiveName: sysdiagnoseRoot }));
}
