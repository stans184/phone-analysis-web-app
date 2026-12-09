/**
 * 대용량 합성 sysdiagnose 아카이브 생성기 — 스트리밍 분석·메모리 동작 확인용.
 * 데모 픽스처(가상 시리얼)를 실제 경로 구조에 넣고, 사이사이에 압축되지 않는 큰 더미 파일을 채운다.
 * 결과물은 저장소가 아니라 OS 임시 폴더에 만든다.
 *
 *   npm run fixture:large            → 약 300MB
 *   npm run fixture:large -- 600     → 약 600MB
 */
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';
import { tarEndParts, tarEntryParts, tarHeaderBlock } from '../src/test-utils/tarBuilder.ts';

const ROOT = 'sysdiagnose_2026.12.01_09-00-12+0900_iPhone-OS_iPhone_23B85';
const fixtures = fileURLToPath(new URL('../src/fixtures/sysdiagnose/', import.meta.url));
const targetMB = Number(process.argv[2] ?? 300);
if (!Number.isFinite(targetMB) || targetMB < 10) {
  console.error('크기는 10(MB) 이상 숫자로 주세요.');
  process.exit(1);
}

const outDir = join(tmpdir(), 'hw-inspector-fixtures');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, `${ROOT}-${targetMB}MB.tar.gz`);

const gzip = createGzip({ level: 1 });
const out = createWriteStream(outPath);
gzip.pipe(out);
let written = 0;

async function write(chunk: Uint8Array) {
  written += chunk.length;
  if (!gzip.write(chunk)) await once(gzip, 'drain');
}

async function writeFile(path: string, data: Uint8Array | string) {
  for (const part of tarEntryParts({ path: `${ROOT}/${path}`, data })) await write(part);
}

async function writeDir(path: string) {
  for (const part of tarEntryParts({ path: `${ROOT}/${path}/`, type: 'directory' })) await write(part);
}

/** 압축되지 않는 큰 파일을 1MB 씩 스트리밍으로 쓴다 (메모리에 통째로 올리지 않음). */
async function writeFiller(path: string, sizeMB: number) {
  const size = sizeMB * 1024 * 1024;
  await write(tarHeaderBlock({ name: `${ROOT}/${path}`.slice(0, 99), size, typeflag: '0' }));
  for (let left = size; left > 0; left -= 1024 * 1024) await write(randomBytes(Math.min(left, 1024 * 1024)));
}

const fixture = (rel: string) => readFileSync(join(fixtures, rel));

const fillerCount = 6;
const fillerMB = Math.max(1, Math.round(targetMB / fillerCount));

await writeDir('');
await writeFile('sysctl.txt', fixture('sysctl.txt'));
await writeDir('logs');
// 작은 로그 파일 다수 (엔트리 수가 많은 실제 아카이브 흉내)
for (let i = 0; i < 1500; i++) {
  await writeFile(`logs/Misc/entry-${String(i).padStart(4, '0')}.log`, `dummy log ${i}\n`.repeat(8));
}
await writeFiller('system_logs.logarchive/Persist/0000000000000001.tracev3', fillerMB);
await writeDir('ioreg');
await writeFile('ioreg/IODeviceTree.txt', fixture('ioreg/IODeviceTree.txt'));
await writeFiller('system_logs.logarchive/Persist/0000000000000002.tracev3', fillerMB);
await writeFile('crashes_and_spins/Analytics-2026-11-30-090008.ips.ca.synced', fixture('crashes_and_spins/Analytics-2026-11-30-090008.ips.ca.synced'));
await writeFile('crashes_and_spins/Analytics-2026-12-01-090012.ips.ca.synced', fixture('crashes_and_spins/Analytics-2026-12-01-090012.ips.ca.synced'));
await writeFiller('system_logs.logarchive/Persist/0000000000000003.tracev3', fillerMB);
await writeFile('logs/BatteryHealth/BatteryHealth.log', fixture('logs/BatteryHealth/BatteryHealth.log'));
await writeFile('logs/BatteryUI/BatteryUI.plist', fixture('logs/BatteryUI/BatteryUI.plist'));
await writeFiller('system_logs.logarchive/Special/0000000000000004.tracev3', fillerMB);
await writeFiller('system_logs.logarchive/Special/0000000000000005.tracev3', fillerMB);
await writeFile('disks.txt', fixture('disks.txt'));
await writeFiller('system_logs.logarchive/Signpost/0000000000000006.tracev3', fillerMB);
// 가장 중요한 파일을 맨 끝에 둬서 아카이브 전체를 끝까지 스트리밍하는지 확인한다.
await writeFile('ioreg/IOService.txt', fixture('ioreg/IOService.txt'));
for (const part of tarEndParts(written)) await write(part);

gzip.end();
await once(out, 'close');
const mb = statSync(outPath).size / 1024 / 1024;
console.log(`생성: ${outPath}`);
console.log(`크기: ${mb.toFixed(1)}MB (압축 전 ${(written / 1024 / 1024).toFixed(1)}MB, 항목 ${1500 + 16}개 안팎)`);
