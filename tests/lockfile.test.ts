/**
 * Windows 에서 만든 package-lock.json 으로 GitHub Actions(ubuntu)의 `npm ci` 가 실패하지 않도록,
 * 운영체제별 네이티브 바이너리마다 Linux x64 항목도 lockfile 에 기록되어 있는지 확인한다.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface LockPackage {
  os?: string[];
  cpu?: string[];
  optional?: boolean;
}

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')) as {
  lockfileVersion: number;
  packages: Record<string, LockPackage>;
};

/** 'node_modules/@rollup/rollup-win32-x64-msvc' → '@rollup/rollup' (플랫폼 접미사 제거) */
function family(path: string): string {
  const name = path.replace(/^.*node_modules\//, '');
  return name.replace(/[-.](win32|linux|darwin|android|freebsd|openbsd|sunos|aix|netbsd|openharmony|wasm32).*$/, '');
}

describe('package-lock.json', () => {
  it('lockfileVersion 3 이상', () => {
    expect(lock.lockfileVersion).toBeGreaterThanOrEqual(3);
  });

  it('Windows 용 네이티브 바이너리가 있는 패키지는 Linux x64 바이너리도 기록되어 있다', () => {
    const entries = Object.entries(lock.packages);
    // 플랫폼별 바이너리 묶음(@scope/pkg-win32-x64-msvc 등)만 비교한다.
    // napi-windows-process-start-time 처럼 원래 Windows 에서만 쓰는 보조 패키지는 제외.
    const winFamilies = new Set(
      entries
        .filter(([path, p]) => /[-.]win32/.test(path) && p.os?.includes('win32') && p.cpu?.includes('x64'))
        .map(([path]) => family(path)),
    );
    expect(winFamilies.size).toBeGreaterThan(0);
    const missing = [...winFamilies].filter(
      (fam) => !entries.some(([path, p]) => family(path) === fam && p.os?.includes('linux') && p.cpu?.includes('x64')),
    );
    expect(missing).toEqual([]);
  });
});
