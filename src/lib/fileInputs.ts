/**
 * 드래그앤드롭·파일 선택 입력을 분석 요청으로 바꾼다.
 * 폴더를 통째로 넣어도 분석 대상 파일만 골라 File 핸들로 넘긴다 (내용은 워커에서 스트리밍으로 읽음).
 */
import { classifyPath } from '../parsers/fileClassifier';
import type { InputFile } from '../worker/pipeline';

export type AnalysisRequest =
  | { kind: 'archive'; file: File }
  | { kind: 'files'; files: InputFile[]; label: string; scanned: number };

const ARCHIVE_NAME = /\.(tar\.gz|tgz|tar|gz)$/i;
/** 폴더 안에서 고를 때는 로그 조각(.gz)과 헷갈리지 않도록 tar 계열만 본다. */
const TAR_ARCHIVE_NAME = /\.(tar\.gz|tgz|tar)$/i;

export function isArchiveName(name: string): boolean {
  return ARCHIVE_NAME.test(name);
}

function filePath(file: File): string {
  return (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
}

function labelFor(files: InputFile[], scanned: number): string {
  const roots = new Set(files.map((f) => f.path.split('/')[0]));
  if (files.length && roots.size === 1 && files[0].path.includes('/')) return [...roots][0];
  return scanned === 1 ? files[0]?.path ?? '파일 1개' : `파일 ${scanned}개`;
}

/** 파일 목록 → 분석 요청. 압축 파일 하나면 아카이브 모드, 아니면 대상 파일만 고른다. */
export function requestFromFiles(entries: InputFile[]): AnalysisRequest | { kind: 'empty'; scanned: number } {
  if (entries.length === 1 && isArchiveName(entries[0].path) && entries[0].blob instanceof File) {
    return { kind: 'archive', file: entries[0].blob };
  }
  const matched = entries.filter((f) => classifyPath(f.path) !== null);
  if (!matched.length) {
    const archive = entries.find((f) => TAR_ARCHIVE_NAME.test(f.path) && f.blob instanceof File);
    if (archive) return { kind: 'archive', file: archive.blob as File };
    return { kind: 'empty', scanned: entries.length };
  }
  return { kind: 'files', files: matched, label: labelFor(matched, entries.length), scanned: entries.length };
}

export function inputFilesFromList(list: FileList | File[]): InputFile[] {
  return Array.from(list, (file) => ({ path: filePath(file), blob: file }));
}

/* ---------- 드롭된 폴더 순회 (webkitGetAsEntry) ---------- */

interface FsEntry {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath: string;
}
interface FsFileEntry extends FsEntry {
  file(success: (file: File) => void, error?: (err: unknown) => void): void;
}
interface FsDirectoryEntry extends FsEntry {
  createReader(): { readEntries(success: (entries: FsEntry[]) => void, error?: (err: unknown) => void): void };
}

function readAllEntries(dir: FsDirectoryEntry): Promise<FsEntry[]> {
  const reader = dir.createReader();
  const all: FsEntry[] = [];
  return new Promise((resolve, reject) => {
    // readEntries 는 한 번에 최대 100개씩만 돌려주므로 빈 배열이 나올 때까지 반복한다.
    const next = () =>
      reader.readEntries((batch) => {
        if (!batch.length) resolve(all);
        else {
          all.push(...batch);
          next();
        }
      }, reject);
    next();
  });
}

function entryFile(entry: FsFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

/**
 * DataTransfer → InputFile[]. 폴더는 재귀로 훑되, 분석 대상(또는 압축 파일)만 File 로 연다.
 * scanned 는 훑어본 전체 파일 수.
 */
export async function inputFilesFromDrop(dt: DataTransfer): Promise<{ files: InputFile[]; scanned: number }> {
  const roots: FsEntry[] = [];
  for (const item of Array.from(dt.items)) {
    if (item.kind !== 'file') continue;
    const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry?.();
    if (entry) roots.push(entry);
  }
  // 폴더 순회를 지원하지 않으면 평범한 파일 목록으로 처리
  if (!roots.length) {
    const files = inputFilesFromList(dt.files);
    return { files, scanned: files.length };
  }

  const out: InputFile[] = [];
  let scanned = 0;
  const single = roots.length === 1 && roots[0].isFile;

  const walk = async (entry: FsEntry): Promise<void> => {
    if (entry.isDirectory) {
      for (const child of await readAllEntries(entry as FsDirectoryEntry)) await walk(child);
      return;
    }
    scanned++;
    const path = entry.fullPath.replace(/^\/+/, '');
    if (single || classifyPath(path) !== null || TAR_ARCHIVE_NAME.test(path)) {
      out.push({ path, blob: await entryFile(entry as FsFileEntry) });
    }
  };
  for (const root of roots) await walk(root);
  return { files: out, scanned };
}
