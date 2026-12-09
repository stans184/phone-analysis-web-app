/**
 * 대용량 합성 Galaxy bugreport ZIP 생성기 — ZIP 선택 읽기·스트리밍 분석·메모리 동작 확인용.
 * 데모 픽스처(S26 Ultra, 가상 시리얼) 본문 뒤에 하드웨어와 무관한 큰 dumpsys 섹션을 붙여 deflate 로 압축하고,
 * 압축되지 않는 큰 로그 묶음(FS/…/logcat.*)을 stored 로 채운다. 결과물은 저장소가 아니라 OS 임시 폴더에 만든다.
 *
 *   npm run fixture:galaxy            → 약 300MB
 *   npm run fixture:galaxy -- 600     → 약 600MB
 */
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createWriteStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { constants, crc32, createDeflateRaw } from 'node:zlib';

const MAIN = 'bugreport-pa3qksx-BP4A.251105.006-2026-12-01-09-00-12.txt';
const fixtures = fileURLToPath(new URL('../src/fixtures/galaxy/', import.meta.url));
const targetMB = Number(process.argv[2] ?? 300);
if (!Number.isFinite(targetMB) || targetMB < 10) {
  console.error('크기는 10(MB) 이상 숫자로 주세요.');
  process.exit(1);
}

const outDir = join(tmpdir(), 'hw-inspector-fixtures');
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, `bugreport-pa3qksx-DEMO-${targetMB}MB.zip`);
const out = createWriteStream(outPath);
let offset = 0;

interface Central {
  name: Buffer;
  method: number;
  flags: number;
  crc: number;
  csize: number;
  usize: number;
  offset: number;
}
const central: Central[] = [];

async function write(chunk: Uint8Array) {
  offset += chunk.length;
  if (!out.write(chunk)) await once(out, 'drain');
}

function localHeader(name: Buffer, method: number, flags: number, crc: number, csize: number, usize: number): Buffer {
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(flags, 6);
  h.writeUInt16LE(method, 8);
  h.writeUInt32LE(0x5a210000, 10); // 시각·날짜 (임의 고정값)
  h.writeUInt32LE(crc >>> 0, 14);
  h.writeUInt32LE(csize, 18);
  h.writeUInt32LE(usize, 22);
  h.writeUInt16LE(name.length, 26);
  h.writeUInt16LE(0, 28);
  return Buffer.concat([h, name]);
}

/** 작은 항목: 메모리에서 바로 stored 로 */
async function storedSmall(nameText: string, data: Buffer) {
  const name = Buffer.from(nameText, 'utf8');
  const crc = crc32(data);
  central.push({ name, method: 0, flags: 0x800, crc, csize: data.length, usize: data.length, offset });
  await write(localHeader(name, 0, 0x800, crc, data.length, data.length));
  await write(data);
}

/** 큰 stored 항목: 1MB 씩 쓰고 크기·CRC 는 데이터 디스크립터로 (bugreport 의 실제 구조와 같다) */
async function storedStream(nameText: string, sizeMB: number) {
  const name = Buffer.from(nameText, 'utf8');
  const start = offset;
  const flags = 0x808;
  await write(localHeader(name, 0, flags, 0, 0, 0));
  let crc = 0;
  let size = 0;
  for (let left = sizeMB * 1024 * 1024; left > 0; left -= 1024 * 1024) {
    const chunk = randomBytes(Math.min(left, 1024 * 1024));
    crc = crc32(chunk, crc);
    size += chunk.length;
    await write(chunk);
  }
  await writeDescriptor(crc, size, size);
  central.push({ name, method: 0, flags, crc, csize: size, usize: size, offset: start });
}

async function writeDescriptor(crc: number, csize: number, usize: number) {
  const d = Buffer.alloc(16);
  d.writeUInt32LE(0x08074b50, 0);
  d.writeUInt32LE(crc >>> 0, 4);
  d.writeUInt32LE(csize, 8);
  d.writeUInt32LE(usize, 12);
  await write(d);
}

/** 큰 deflate 항목: 텍스트 조각을 차례로 압축하며 바로 쓴다 */
async function deflatedStream(nameText: string, parts: AsyncIterable<string> | Iterable<string>) {
  const name = Buffer.from(nameText, 'utf8');
  const start = offset;
  const flags = 0x808;
  await write(localHeader(name, 8, flags, 0, 0, 0));
  const deflate = createDeflateRaw({ level: constants.Z_DEFAULT_COMPRESSION });
  let crc = 0;
  let usize = 0;
  let csize = 0;
  const pump = (async () => {
    for await (const chunk of deflate as AsyncIterable<Buffer>) {
      csize += chunk.length;
      await write(chunk);
    }
  })();
  for await (const text of parts) {
    const buf = Buffer.from(text, 'utf8');
    crc = crc32(buf, crc);
    usize += buf.length;
    if (!deflate.write(buf)) await once(deflate, 'drain');
  }
  deflate.end();
  await pump;
  await writeDescriptor(crc, csize, usize);
  central.push({ name, method: 8, flags, crc, csize, usize, offset: start });
}

/** 하드웨어와 무관한 패키지 목록 섹션 (분석기는 이 줄들을 읽고 버려야 한다) */
function* packageSection(totalMB: number): Generator<string> {
  yield '------ DUMPSYS (/system/bin/dumpsys) ------\n';
  yield '-------------------------------------------------------------------------------\nDUMP OF SERVICE package:\n';
  const target = totalMB * 1024 * 1024;
  let size = 0;
  for (let i = 0; size < target; i++) {
    const lines: string[] = [];
    for (let j = 0; j < 200; j++, i++) {
      const id = i.toString(36).padStart(6, '0');
      lines.push(
        `  Package [com.example.app${id}] (${(i * 2654435761 >>> 0).toString(16)}):`,
        `    versionCode=${100000 + (i % 9973)} minSdk=28 targetSdk=36`,
        `    lastUpdateTime=2026-11-${String((i % 28) + 1).padStart(2, '0')} 0${i % 10}:${String(i % 60).padStart(2, '0')}:00`,
      );
    }
    const chunk = lines.join('\n') + '\n';
    size += chunk.length;
    yield chunk;
  }
  yield '--------- 1.20s was the duration of dumpsys package, ending at: 2026-12-01 09:01:40\n';
}

const bodyMB = Math.max(8, Math.round(targetMB * 0.4));
const fillerMB = Math.max(1, targetMB - Math.round(bodyMB / 6));
const fillerCount = 4;

await storedSmall('version.txt', Buffer.from('2.0'));
await storedSmall('main_entry.txt', Buffer.from(MAIN));
for (let i = 0; i < fillerCount / 2; i++) await storedStream(`FS/data/misc/logd/logcat.0${i + 1}`, Math.round(fillerMB / fillerCount));
await deflatedStream(MAIN, (function* () {
  yield readFileSync(join(fixtures, 'bugreport-pa3qksx-S26Ultra-DEMO.txt'), 'utf8');
  yield '\n';
  yield* packageSection(bodyMB);
})());
await storedSmall('dumpstate_board.txt', readFileSync(join(fixtures, 'dumpstate_board.txt')));
for (let i = fillerCount / 2; i < fillerCount; i++) await storedStream(`FS/data/misc/logd/logcat.0${i + 1}`, Math.round(fillerMB / fillerCount));

// 중앙 디렉터리 + 끝 레코드
const dirStart = offset;
for (const c of central) {
  const h = Buffer.alloc(46);
  h.writeUInt32LE(0x02014b50, 0);
  h.writeUInt16LE(20, 4);
  h.writeUInt16LE(20, 6);
  h.writeUInt16LE(c.flags, 8);
  h.writeUInt16LE(c.method, 10);
  h.writeUInt32LE(0x5a210000, 12);
  h.writeUInt32LE(c.crc >>> 0, 16);
  h.writeUInt32LE(c.csize, 20);
  h.writeUInt32LE(c.usize, 24);
  h.writeUInt16LE(c.name.length, 28);
  h.writeUInt32LE(c.offset, 42);
  await write(Buffer.concat([h, c.name]));
}
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(central.length, 8);
eocd.writeUInt16LE(central.length, 10);
eocd.writeUInt32LE(offset - dirStart, 12);
eocd.writeUInt32LE(dirStart, 16);
await write(eocd);
out.end();
await once(out, 'finish');

const main = central.find((c) => c.name.toString() === MAIN)!;
console.log(`만듦: ${outPath}`);
console.log(`크기: ${(statSync(outPath).size / 1024 / 1024).toFixed(1)}MB · 본문 ${(main.usize / 1024 / 1024).toFixed(1)}MB (압축 ${(main.csize / 1024 / 1024).toFixed(1)}MB)`);
