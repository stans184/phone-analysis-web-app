/**
 * 드래그앤드롭·파일 선택 입력을 InputFile 목록으로 바꾼다.
 * 폴더를 통째로 넣어도 분석 대상이 될 수 있는 파일만 File 핸들로 연다 (내용은 워커에서 스트리밍으로 읽음).
 * 어느 기기의 로그인지는 detect.ts 가 판별한다.
 */
import { classifyGalaxyPath } from '../parsers/galaxy/fileClassifier';
import { classifyPath } from '../parsers/iphone/fileClassifier';
import type { InputFile } from '../worker/pipeline';
import { TAR_ARCHIVE_NAME } from './detect';

/** 폴더 안에서 열어 둘 파일: 두 플랫폼의 로그 이름 · 압축 파일 · 이름으로 모르는 텍스트 */
function worthOpening(path: string): boolean {
  return classifyPath(path) !== null || classifyGalaxyPath(path) !== null || TAR_ARCHIVE_NAME.test(path) || /\.(zip|txt|log)$/i.test(path);
}

function filePath(file: File): string {
  return (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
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
    if (single || worthOpening(path)) {
      out.push({ path, blob: await entryFile(entry as FsFileEntry) });
    }
  };
  for (const root of roots) await walk(root);
  return { files: out, scanned };
}
