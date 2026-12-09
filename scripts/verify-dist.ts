/**
 * 빌드 결과물(dist/) 검증 — 배포 전에 CI 에서도 실행한다.
 *
 *   npm run build && npm run verify:dist
 *   ($env:VITE_BASE_PATH='/repo/'; npm run build; npm run verify:dist   ← PowerShell 하위 경로 빌드)
 *
 * 확인 항목
 *  1. CSP 메타가 <head> 의 첫 요소이고 값이 명세와 정확히 같다 (원본 index.html 에는 없어야 함)
 *  2. 인라인 스크립트·인라인 이벤트 핸들러가 없다 (script-src 'self')
 *  3. index.html 의 로컬 URL 이 모두 base 로 시작한다
 *  4. manifest 의 id/start_url/scope 가 base 이고 아이콘 파일이 실제로 있다
 *  5. 서비스 워커가 폰트·아이콘까지 사전 캐시한다
 *  6. 번들 어디에도 허용 목록 밖의 외부 URL·네트워크 API 가 없다
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROD_CSP } from './csp.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, process.argv[2] ?? 'dist');
const base = process.env.VITE_BASE_PATH || '/';

const failures: string[] = [];
const notes: string[] = [];
const check = (ok: boolean, message: string) => {
  if (!ok) failures.push(message);
};

/** 문자열 리터럴로만 존재하고 요청하지 않는 외부 URL 허용 목록 (이유 포함) */
const URL_ALLOWLIST: { pattern: RegExp; reason: string }[] = [
  { pattern: /^http:\/\/www\.w3\.org\//, reason: 'SVG/XML 네임스페이스 식별자' },
  { pattern: /^https:\/\/react\.dev\/errors\//, reason: 'React 프로덕션 오류 메시지 안내 문구' },
  { pattern: /^http:\/\/www\.apple\.com\/DTDs\/PropertyList-1\.0\.dtd/, reason: '데모 plist 의 DOCTYPE 문자열 (파서는 외부 DTD 를 읽지 않음)' },
  { pattern: /^https:\/\/tailwindcss\.com$/, reason: 'Tailwind CSS 라이선스 주석' },
  { pattern: /^https:\/\/bit\.ly\/wb-precache$/, reason: 'Workbox 콘솔 경고 문구 안의 안내 링크 (요청하지 않음)' },
];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html 이 없습니다. 먼저 npm run build 를 실행하세요.');
  process.exit(1);
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const sourceHtml = readFileSync(join(root, 'index.html'), 'utf8');

// 1. CSP
const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1] ?? '';
const firstTag = head.trim().match(/^<[^>]+>/)?.[0] ?? '';
check(/http-equiv="Content-Security-Policy"/i.test(firstTag), `CSP 메타가 <head> 첫 요소가 아닙니다: ${firstTag}`);
const csp = firstTag.match(/content="([^"]*)"/)?.[1]?.replace(/&#39;|&apos;/g, "'");
check(csp === PROD_CSP, `CSP 값이 명세와 다릅니다:\n    실제: ${csp}\n    명세: ${PROD_CSP}`);
check((html.match(/Content-Security-Policy/g) ?? []).length === 1, 'CSP 메타가 두 번 이상 있습니다');
check(!/Content-Security-Policy/i.test(sourceHtml), '원본 index.html 에 CSP 가 하드코딩되어 있습니다 (빌드 훅으로만 주입해야 함)');

// 2. 인라인 스크립트/핸들러
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
  check(/\ssrc=/.test(m[1]) && m[2].trim() === '', `인라인 스크립트가 있습니다: ${m[0].slice(0, 120)}`);
}
check(!/\son[a-z]+\s*=/i.test(html), '인라인 이벤트 핸들러(on*=)가 있습니다');

// 3. 로컬 URL 이 base 로 시작
for (const m of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) {
  const url = m[1];
  if (/^(data:|#|mailto:)/.test(url)) continue;
  check(!/^[a-z]+:\/\//i.test(url), `index.html 에 외부 URL 이 있습니다: ${url}`);
  check(url.startsWith(base), `base(${base}) 로 시작하지 않는 URL: ${url}`);
}

// 4. manifest
const manifestPath = join(dist, 'manifest.webmanifest');
check(existsSync(manifestPath), 'manifest.webmanifest 가 없습니다');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
    id?: string;
    start_url?: string;
    scope?: string;
    icons?: { src: string; sizes: string; purpose?: string }[];
  };
  check(manifest.start_url === base, `manifest.start_url(${manifest.start_url}) ≠ base(${base})`);
  check(manifest.scope === base, `manifest.scope(${manifest.scope}) ≠ base(${base})`);
  check(manifest.id === base, `manifest.id(${manifest.id}) ≠ base(${base})`);
  for (const icon of manifest.icons ?? []) {
    check(existsSync(join(dist, icon.src.replace(base, ''))), `manifest 아이콘 파일이 없습니다: ${icon.src}`);
  }
  check(!!manifest.icons?.some((i) => i.purpose === 'maskable'), 'maskable 아이콘이 없습니다');
  check(html.includes(`href="${base}manifest.webmanifest"`), 'index.html 에 manifest 링크가 없습니다');
}
for (const icon of ['apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'favicon.svg']) {
  check(existsSync(join(dist, icon)), `${icon} 이 dist 에 없습니다`);
}
check(html.includes(`href="${base}apple-touch-icon.png"`), 'apple-touch-icon 링크 경로가 base 와 맞지 않습니다');

// 5. 서비스 워커 사전 캐시
const swPath = join(dist, 'sw.js');
check(existsSync(swPath), 'sw.js 가 없습니다');
if (existsSync(swPath)) {
  const sw = readFileSync(swPath, 'utf8');
  for (const needle of ['index.html', '.woff2', 'apple-touch-icon.png', 'pwa-512x512.png', 'manifest.webmanifest']) {
    check(sw.includes(needle), `서비스 워커 사전 캐시에 ${needle} 가 없습니다`);
  }
}

// 6. 외부 URL·네트워크 API
const TEXT = /\.(js|mjs|css|html|svg|webmanifest|json|txt)$/;
const files = walk(dist).filter((f) => TEXT.test(f));
const allowed = new Map<string, string>();
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const rel = relative(dist, file).replaceAll('\\', '/');
  for (const m of text.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) {
    const rule = URL_ALLOWLIST.find((r) => r.pattern.test(m[0]));
    if (rule) allowed.set(m[0].replace(/(\/errors\/).*/, '$1…'), rule.reason);
    else failures.push(`허용되지 않은 외부 URL: ${m[0]} (${rel})`);
  }
  if (rel.endsWith('.css')) {
    check(!/url\(\s*["']?data:font/i.test(text), `CSS 에 data: 폰트가 있습니다 (CSP 의 default-src 'self' 에 막힘): ${rel}`);
    check(!/@import\s+url\(\s*["']?https?:/i.test(text), `CSS 가 외부 스타일을 import 합니다: ${rel}`);
  }
  if (rel.endsWith('.js') && rel !== 'sw.js' && !rel.startsWith('workbox-')) {
    for (const api of ['sendBeacon', 'new WebSocket', 'new EventSource', 'XMLHttpRequest']) {
      check(!text.includes(api), `앱 번들에 네트워크 API(${api})가 있습니다: ${rel}`);
    }
    if (/\bfetch\(/.test(text)) notes.push(`참고: ${rel} 에 fetch( 문자열이 있습니다 — CSP connect-src 'self' 로 외부 요청은 차단됩니다.`);
  }
}

const fonts = walk(dist).filter((f) => f.endsWith('.woff2'));
check(fonts.length > 0, '번들된 woff2 폰트가 없습니다 (로컬 폰트가 빠졌을 수 있음)');

console.log(`dist 검증 — base: ${base}`);
console.log(`  텍스트 파일 ${files.length}개, 폰트 ${fonts.length}개 검사`);
for (const [url, reason] of allowed) console.log(`  허용된 URL 문자열: ${url} — ${reason}`);
for (const n of notes) console.log(`  ${n}`);
if (failures.length) {
  console.error(`\n실패 ${failures.length}건:`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log('  ✓ 모든 검사 통과');
