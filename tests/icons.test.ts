/** public/ 아이콘이 실제 PNG 이고 선언한 크기와 일치하는지 확인한다 (iOS 홈 화면·PWA 설치용). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function readPng(name: string) {
  const buf = readFileSync(new URL(`../public/${name}`, import.meta.url));
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return {
    signature: [...buf.subarray(0, 8)],
    chunk: buf.subarray(12, 16).toString('ascii'),
    width: view.getUint32(16),
    height: view.getUint32(20),
    bitDepth: buf[24],
    colorType: buf[25],
  };
}

describe('PWA 아이콘', () => {
  it.each([
    ['apple-touch-icon.png', 180],
    ['pwa-192x192.png', 192],
    ['pwa-512x512.png', 512],
  ])('%s 는 %dpx 불투명 PNG', (name, size) => {
    const png = readPng(name);
    expect(png.signature).toEqual(PNG_SIGNATURE);
    expect(png.chunk).toBe('IHDR');
    expect([png.width, png.height]).toEqual([size, size]);
    expect(png.bitDepth).toBe(8);
    expect(png.colorType).toBe(2); // RGB, 알파 없음 → iOS 에서 검은 배경이 끼지 않음
  });

  it('favicon.svg 는 외부 리소스를 참조하지 않는다', () => {
    const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
    expect(svg).toMatch(/^<svg /);
    expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:|href=/);
  });
});
