/**
 * PWA·홈 화면 아이콘 생성기 (의존성 없음).
 * 부호 거리장(SDF)으로 도형을 안티에일리어싱해 그리고, node:zlib 로 PNG 를 직접 인코딩한다.
 *
 *   npm run icons
 *
 * 결과물: public/apple-touch-icon.png (180), public/pwa-192x192.png, public/pwa-512x512.png, public/favicon.svg
 * PNG 는 모두 불투명 RGB(컬러 타입 2)라 iOS 홈 화면 아이콘에 검은 테두리가 생기지 않고,
 * 가장자리까지 배경을 채워 maskable 아이콘으로도 쓸 수 있다.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

type RGB = [number, number, number];

const BG: RGB = [12, 13, 11]; // #0c0d0b
const INK: RGB = [236, 235, 228]; // #ecebe4
const ACCENT: RGB = [255, 107, 44]; // #ff6b2c
const DOT: RGB = [46, 47, 42];

/** 단위 좌표(0~1) 기준 도형 정의 — favicon.svg 와 같은 비율을 쓴다. */
const PHONE = { cx: 0.5, cy: 0.5, hw: 0.152, hh: 0.31, r: 0.07, stroke: 0.034 };
const CHIP = { cx: 0.5, cy: 0.5, r: 0.062 };
const GRID_STEP = 1 / 12;
const GRID_DOT_R = 0.0065;

function sdRoundRect(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number): number {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdCircle(px: number, py: number, cx: number, cy: number, r: number): number {
  return Math.hypot(px - cx, py - cy) - r;
}

/** 거리(단위 좌표) → 픽셀 커버리지 0~1 */
function coverage(d: number, size: number): number {
  return Math.min(1, Math.max(0, 0.5 - d * size));
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function renderIcon(size: number): Uint8Array {
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / size;
      const py = (y + 0.5) / size;
      let c: RGB = BG;

      // 방안지 점 격자 (아주 옅게)
      const gx = Math.round(px / GRID_STEP) * GRID_STEP;
      const gy = Math.round(py / GRID_STEP) * GRID_STEP;
      c = mix(c, DOT, coverage(sdCircle(px, py, gx, gy, GRID_DOT_R), size) * 0.9);

      // 아이폰 윤곽 (외곽선)
      const phone = sdRoundRect(px, py, PHONE.cx, PHONE.cy, PHONE.hw, PHONE.hh, PHONE.r);
      // 윤곽 안쪽은 격자를 지운다
      c = mix(c, BG, coverage(phone, size));
      c = mix(c, INK, coverage(Math.abs(phone) - PHONE.stroke / 2, size));

      // 중앙 부품(칩) 점
      c = mix(c, ACCENT, coverage(sdCircle(px, py, CHIP.cx, CHIP.cy, CHIP.r), size));

      const i = (y * size + x) * 3;
      rgb[i] = Math.round(c[0]);
      rgb[i + 1] = Math.round(c[1]);
      rgb[i + 2] = Math.round(c[2]);
    }
  }
  return rgb;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** 8비트 RGB PNG 인코딩 (필터 0) */
export function encodePng(size: number, rgb: Uint8Array): Uint8Array {
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, size);
  view.setUint32(4, size);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor (알파 없음)
  const stride = size * 3;
  const raw = new Uint8Array((stride + 1) * size);
  for (let y = 0; y < size; y++) raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', new Uint8Array(0)),
  ];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    png.set(p, offset);
    offset += p.length;
  }
  return png;
}

const hex = (c: RGB) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** 탭 아이콘용 SVG (모서리를 둥글린 같은 마크) */
export function faviconSvg(): string {
  const s = 64;
  // 16px 탭 아이콘에서도 선이 뭉개지지 않도록 굵고 크게 그린다.
  const p = { cx: 0.5, cy: 0.5, hw: 0.21, hh: 0.37, r: 0.09, stroke: 0.085 };
  const chip = { cx: 0.5, cy: 0.5, r: 0.085 };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="14" fill="${hex(BG)}"/>
  <rect x="${((p.cx - p.hw) * s).toFixed(2)}" y="${((p.cy - p.hh) * s).toFixed(2)}" width="${(p.hw * 2 * s).toFixed(2)}" height="${(p.hh * 2 * s).toFixed(2)}" rx="${(p.r * s).toFixed(2)}" fill="none" stroke="${hex(INK)}" stroke-width="${(p.stroke * s).toFixed(2)}"/>
  <circle cx="${chip.cx * s}" cy="${chip.cy * s}" r="${(chip.r * s).toFixed(2)}" fill="${hex(ACCENT)}"/>
</svg>
`;
}

const OUTPUTS = [
  { file: 'apple-touch-icon.png', size: 180 },
  { file: 'pwa-192x192.png', size: 192 },
  { file: 'pwa-512x512.png', size: 512 },
];

function main() {
  const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
  mkdirSync(publicDir, { recursive: true });
  for (const { file, size } of OUTPUTS) {
    const png = encodePng(size, renderIcon(size));
    writeFileSync(join(publicDir, file), png);
    console.log(`  ${file.padEnd(22)} ${size}x${size}  ${png.length} bytes`);
  }
  writeFileSync(join(publicDir, 'favicon.svg'), faviconSvg());
  console.log('  favicon.svg');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
