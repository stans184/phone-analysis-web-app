/**
 * 넣은 파일이 어느 기기의 로그인지 판별한다. 사용자가 고른 플랫폼과 상관없이
 * 파일 앞부분(매직 바이트·텍스트 머리말)을 먼저 보고, 그다음 파일 이름을 본다.
 *   gzip / tar  → iPhone sysdiagnose     ZIP(PK)        → Galaxy bugreport
 *   ioreg·Analytics 이름 → iPhone 로그    dumpstate 머리말 → Galaxy 텍스트
 */
import { isZipSignature } from '../archive/zip';
import { baseName } from '../parsers/common/paths';
import type { GalaxySourceKind, Platform } from '../parsers/common/types';
import { classifyGalaxyPath, looksLikeBugreport } from '../parsers/galaxy/fileClassifier';
import { classifyPath } from '../parsers/iphone/fileClassifier';
import type { InputFile } from '../worker/pipeline';

export type AnalysisRequest =
  | { platform: 'iphone'; kind: 'archive'; file: File; label: string }
  | { platform: 'iphone'; kind: 'files'; files: InputFile[]; label: string }
  | { platform: 'galaxy'; kind: 'zip'; file: File; label: string }
  | { platform: 'galaxy'; kind: 'files'; files: InputFile[]; label: string };

export type Detection = AnalysisRequest | { kind: 'empty'; scanned: number } | { kind: 'mixed'; scanned: number };

export const TAR_ARCHIVE_NAME = /\.(tar\.gz|tgz|tar)$/i;
const ZIP_NAME = /\.zip$/i;
const TEXT_NAME = /\.(txt|log)$/i;
const HEAD_BYTES = 4096;
const MAX_SNIFF = 40;

type Sniffed =
  | { platform: 'iphone'; kind: 'archive' }
  | { platform: 'galaxy'; kind: 'zip' }
  | { platform: 'iphone'; kind: 'file' }
  | { platform: 'galaxy'; kind: 'file'; galaxyKind: GalaxySourceKind };

async function readHead(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(0, HEAD_BYTES).arrayBuffer());
}

function isGzip(b: Uint8Array): boolean {
  return b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b;
}

function isTar(b: Uint8Array): boolean {
  return b.length >= 262 && String.fromCharCode(...b.subarray(257, 262)) === 'ustar';
}

/** 파일 하나의 종류를 판별한다 (판별 실패 시 null). */
export async function sniffFile(file: InputFile): Promise<Sniffed | null> {
  const head = await readHead(file.blob);
  if (isGzip(head) || isTar(head)) return { platform: 'iphone', kind: 'archive' };
  if (isZipSignature(head)) return { platform: 'galaxy', kind: 'zip' };

  const galaxyKind = classifyGalaxyPath(file.path);
  if (galaxyKind) return { platform: 'galaxy', kind: 'file', galaxyKind };
  if (classifyPath(file.path)) return { platform: 'iphone', kind: 'file' };
  if (looksLikeBugreport(new TextDecoder('utf-8').decode(head))) return { platform: 'galaxy', kind: 'file', galaxyKind: 'bugreport' };

  // 내용으로 판별하지 못한 경우 이름만으로 (빈 파일·손상 파일 → 워커가 이유를 알려 준다)
  if (TAR_ARCHIVE_NAME.test(file.path)) return { platform: 'iphone', kind: 'archive' };
  if (ZIP_NAME.test(file.path)) return { platform: 'galaxy', kind: 'zip' };
  return null;
}

export function labelFor(files: InputFile[], scanned: number): string {
  const roots = new Set(files.map((f) => f.path.split('/')[0]));
  if (files.length && roots.size === 1 && files[0].path.includes('/')) return [...roots][0];
  return files.length === 1 ? baseName(files[0].path) : `파일 ${scanned}개`;
}

function fromSniffed(file: InputFile, s: Sniffed): AnalysisRequest | null {
  const label = file.path.split('/').pop() ?? file.path;
  if (s.kind === 'archive') return file.blob instanceof File ? { platform: 'iphone', kind: 'archive', file: file.blob, label } : null;
  if (s.kind === 'zip') return file.blob instanceof File ? { platform: 'galaxy', kind: 'zip', file: file.blob, label } : null;
  if (s.platform === 'galaxy') return { platform: 'galaxy', kind: 'files', files: [{ ...file, kind: s.galaxyKind }], label };
  return { platform: 'iphone', kind: 'files', files: [file], label };
}

/** 파일 목록 → 분석 요청 */
export async function detectRequest(entries: InputFile[]): Promise<Detection> {
  const scanned = entries.length;
  if (scanned === 0) return { kind: 'empty', scanned };
  if (scanned === 1) {
    const s = await sniffFile(entries[0]);
    const req = s ? fromSniffed(entries[0], s) : null;
    return req ?? { kind: 'empty', scanned };
  }

  // 여러 파일(폴더·다중 선택): 이름으로 먼저 고르고, 이름으로 모르는 텍스트만 앞부분을 본다.
  const iphone = entries.filter((f) => classifyPath(f.path) !== null);
  const galaxy: InputFile[] = [];
  for (const f of entries) {
    const kind = classifyGalaxyPath(f.path);
    if (kind) galaxy.push({ ...f, kind });
  }
  if (!iphone.length && !galaxy.some((f) => f.kind === 'bugreport')) {
    const unknown = entries.filter((f) => TEXT_NAME.test(f.path) && classifyPath(f.path) === null && classifyGalaxyPath(f.path) === null && f.blob.size > 0);
    for (const f of unknown.slice(0, MAX_SNIFF)) {
      if (looksLikeBugreport(new TextDecoder('utf-8').decode(await readHead(f.blob)))) galaxy.push({ ...f, kind: 'bugreport' });
    }
  }

  if (iphone.length && galaxy.length) return { kind: 'mixed', scanned };
  if (galaxy.length) return { platform: 'galaxy', kind: 'files', files: galaxy, label: labelFor(galaxy, scanned) };
  if (iphone.length) return { platform: 'iphone', kind: 'files', files: iphone, label: labelFor(iphone, scanned) };

  // 목록 안의 압축 파일 하나
  for (const f of entries) {
    if (!(f.blob instanceof File)) continue;
    if (TAR_ARCHIVE_NAME.test(f.path)) return { platform: 'iphone', kind: 'archive', file: f.blob, label: baseName(f.path) };
    if (ZIP_NAME.test(f.path)) return { platform: 'galaxy', kind: 'zip', file: f.blob, label: baseName(f.path) };
  }
  return { kind: 'empty', scanned };
}

export const PLATFORM_LABEL: Record<Platform, string> = { iphone: 'iPhone', galaxy: 'Galaxy' };
