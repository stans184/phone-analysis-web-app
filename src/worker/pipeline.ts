/**
 * 분석 파이프라인: 파일/아카이브 → 싱크 → 스캐너 → 보고서.
 * DOM 에 의존하지 않아 Worker 와 Vitest(node) 양쪽에서 그대로 실행된다.
 *
 * iPhone: sysdiagnose .tar.gz(스트리밍 TAR) 또는 압축을 푼 폴더/개별 파일
 * Galaxy: bugreport/SysDump .zip(필요한 항목만 해제) 또는 dumpstate 텍스트
 */
import { CappedSink, formatLimit, LimitError, MAX_ROUTED_ENTRY_BYTES, MAX_TAR_BYTES, MAX_ZIP_BODY_BYTES, MAX_ZIP_SIDE_BYTES } from '../archive/limits';
import { openTarStream } from '../archive/openArchive';
import { pumpStream } from '../archive/sinks';
import type { EntrySink } from '../archive/tarStream';
import { streamTar, TarFormatError } from '../archive/tarStream';
import { openZipEntry, readZipDirectory, readZipText, ZipFormatError, type ZipEntry } from '../archive/zip';
import { baseName } from '../parsers/common/paths';
import type { GalaxySourceKind, HardwareReport, SourceKind } from '../parsers/common/types';
import { GalaxyCollector } from '../parsers/galaxy/collector';
import { classifyGalaxyPath } from '../parsers/galaxy/fileClassifier';
import { buildGalaxyReport } from '../parsers/galaxy/report';
import { SourceCollector } from '../parsers/iphone/collector';
import { buildReport } from '../parsers/iphone/report';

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
  /** 파일 이름이 아니라 내용으로 종류를 판별한 경우 (예: 이름이 log.txt 인 bugreport) */
  kind?: SourceKind;
}

export interface AnalyzeOptions {
  demo?: boolean;
  signal?: AbortSignal;
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === 'AbortError';
}

/** 파일 하나를 스캐너로 넘기는 양을 제한한다. 넘치면 그 파일은 '일부만 읽음' 으로 표시한다. */
function capped(sink: EntrySink | null, path: string, warnings: string[], mark: () => void): EntrySink | null {
  if (!sink) return null;
  return new CappedSink(sink, MAX_ROUTED_ENTRY_BYTES, () => {
    mark();
    warnings.push(`${baseName(path)} 이(가) ${formatLimit(MAX_ROUTED_ENTRY_BYTES)} 를 넘어 앞부분만 분석했습니다.`);
  });
}

/** 내용으로 판별한 종류(kind)가 Galaxy 종류일 때만 쓴다 */
function galaxyKind(kind: SourceKind | undefined): GalaxySourceKind | undefined {
  return kind === 'bugreport' || kind === 'dumpstateBoard' ? kind : undefined;
}

/* ================= iPhone ================= */

/** sysdiagnose .tar.gz / .tar 를 스트리밍으로 분석한다. */
export async function analyzeArchive(file: Blob, name: string, onProgress: ProgressHandler, signal?: AbortSignal): Promise<HardwareReport> {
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
      route: (meta) => capped(collector.route(meta.path, meta.size), meta.path, collector.warnings, () => collector.markLastPartial()),
      maxTotalBytes: MAX_TAR_BYTES,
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
      if (e instanceof TarFormatError || e instanceof LimitError) throw e;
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
export async function analyzeFiles(files: InputFile[], label: string, onProgress: ProgressHandler, options: AnalyzeOptions = {}): Promise<HardwareReport> {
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
    const sink = capped(collector.route(file.path, file.blob.size), file.path, collector.warnings, () => collector.markLastPartial());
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

/* ================= Galaxy ================= */

interface ZipTarget {
  entry: ZipEntry;
  kind: GalaxySourceKind;
}

/**
 * ZIP 안에서 읽을 항목을 고른다.
 * 1) main_entry.txt 가 가리키는 본문 → 2) 이름 규칙(bugreport-*.txt, dumpState_*.log) 중 가장 큰 것
 * → 3) 최상위의 가장 큰 .txt/.log. 그리고 dumpstate_board.txt.
 */
export async function chooseZipTargets(file: Blob, entries: ZipEntry[]): Promise<ZipTarget[]> {
  const files = entries.filter((e) => !e.name.endsWith('/'));
  let mainName: string | null = null;
  const pointer = files.find((e) => baseName(e.name).toLowerCase() === 'main_entry.txt');
  if (pointer) {
    try {
      mainName = (await readZipText(file, pointer, 4096)).trim();
    } catch {
      mainName = null;
    }
  }
  const byName = files.filter((e) => classifyGalaxyPath(e.name) === 'bugreport').sort((a, b) => b.uncompressedSize - a.uncompressedSize);
  let main = files.find((e) => mainName && e.name === mainName) ?? byName[0];
  main ??= files
    .filter((e) => /\.(txt|log)$/i.test(e.name) && !e.name.includes('/') && classifyGalaxyPath(e.name) === null && baseName(e.name).toLowerCase() !== 'main_entry.txt')
    .sort((a, b) => b.uncompressedSize - a.uncompressedSize)[0];
  const boards = files.filter((e) => classifyGalaxyPath(e.name) === 'dumpstateBoard');
  return [...(main ? [{ entry: main, kind: 'bugreport' as const }] : []), ...boards.map((entry) => ({ entry, kind: 'dumpstateBoard' as const }))];
}

/** Galaxy bugreport / SysDump .zip 을 분석한다. 필요한 항목만 읽는다. */
export async function analyzeGalaxyZip(file: Blob, name: string, onProgress: ProgressHandler, options: AnalyzeOptions = {}): Promise<HardwareReport> {
  const collector = new GalaxyCollector();
  const entries = await readZipDirectory(file);
  const targets = await chooseZipTargets(file, entries);
  if (!targets.some((t) => t.kind === 'bugreport')) {
    throw new ZipFormatError('ZIP 안에서 bugreport 본문(bugreport-….txt 또는 dumpState_….log)을 찾지 못했습니다. 버그 신고로 만든 ZIP 인지 확인해 주세요.');
  }

  const progress: AnalyzeProgress = {
    phase: 'reading',
    bytesRead: 0,
    totalBytes: targets.reduce((n, t) => n + t.entry.compressedSize, 0),
    entries: entries.length,
    matched: 0,
    current: null,
  };
  const emit = () => onProgress({ ...progress, matched: collector.matched });
  emit();

  let done = 0;
  for (const { entry, kind } of targets) {
    progress.current = entry.name;
    const sink = collector.route(entry.name, entry.uncompressedSize, kind);
    if (!sink) continue;
    emit();
    try {
      const stream = await openZipEntry(
        file,
        entry,
        (n) => {
          progress.bytesRead = done + n;
          emit();
        },
        kind === 'bugreport' ? MAX_ZIP_BODY_BYTES : MAX_ZIP_SIDE_BYTES,
      );
      await pumpStream(stream, sink, undefined, options.signal);
    } catch (e) {
      if (isAbort(e)) throw e;
      if ((e instanceof ZipFormatError || e instanceof LimitError) && kind === 'bugreport') throw e;
      collector.markLastPartial(`압축 해제 중 오류로 일부만 읽었습니다: ${errorMessage(e)}`);
      collector.warnings.push(`${baseName(entry.name)} 을(를) 끝까지 읽지 못했습니다: ${errorMessage(e)}`);
    }
    done += entry.compressedSize;
    progress.bytesRead = done;
  }

  progress.phase = 'analyzing';
  emit();
  return buildGalaxyReport(collector.toInput({ inputLabel: name, demo: options.demo }));
}

/** dumpstate / bugreport 텍스트 파일을 분석한다. */
export async function analyzeGalaxyFiles(files: InputFile[], label: string, onProgress: ProgressHandler, options: AnalyzeOptions = {}): Promise<HardwareReport> {
  const collector = new GalaxyCollector();
  const progress: AnalyzeProgress = {
    phase: 'reading',
    bytesRead: 0,
    totalBytes: files.reduce((n, f) => n + f.blob.size, 0),
    entries: 0,
    matched: 0,
    current: null,
  };
  const emit = () => onProgress({ ...progress, matched: collector.matched });
  const kindOf = (f: InputFile) => galaxyKind(f.kind) ?? classifyGalaxyPath(f.path);
  // 본문을 먼저, 큰 파일을 먼저 (본문이 둘 이상이면 큰 쪽만 분석)
  const ordered = [...files].sort((a, b) => Number(kindOf(b) === 'bugreport') - Number(kindOf(a) === 'bugreport') || b.blob.size - a.blob.size);

  for (const file of ordered) {
    progress.entries++;
    progress.current = file.path;
    const sink = collector.route(file.path, file.blob.size, kindOf(file));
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
  return buildGalaxyReport(collector.toInput({ inputLabel: label, demo: options.demo }));
}
