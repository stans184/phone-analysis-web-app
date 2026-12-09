import { makeField } from '../common/field';
import type { Confidence, Field } from '../common/types';
import { hitEvidence, type GalaxyScan, type Hit } from './scanner';

export interface Found {
  scan: GalaxyScan;
  hit: Hit;
}

/** 여러 스캔 결과(본문 + dumpstate_board)에서 getprop 값을 우선순위 키 순서로 모은다. */
export function propHits(scans: GalaxyScan[], keys: string[]): (Found & { key: string; value: string })[] {
  const out: (Found & { key: string; value: string })[] = [];
  for (const key of keys) {
    for (const scan of scans) {
      const hit = scan.props.get(key);
      const value = hit?.groups[2]?.trim();
      if (hit && value) out.push({ scan, hit, key, value });
    }
  }
  return out;
}

export function fieldFrom<T>(found: Found, value: T, confidence: Confidence = 'confirmed', note?: string, context?: string): Field<T> {
  return makeField(value, confidence, [hitEvidence(found.scan.file, found.hit, context)], note);
}

/** 스캔 목록에서 한 종류의 줄 목록을 (스캔, 줄) 쌍으로 펼친다. */
export function allHits(scans: GalaxyScan[], pick: (scan: GalaxyScan) => Hit[] | Hit | undefined): Found[] {
  const out: Found[] = [];
  for (const scan of scans) {
    const v = pick(scan);
    if (!v) continue;
    for (const hit of Array.isArray(v) ? v : [v]) out.push({ scan, hit });
  }
  return out;
}

/** '20240315', '2024-03-15', '2024.03.15', 유닉스 초 → 'YYYY-MM-DD'. 해석하지 못하면 null */
export function normalizeDate(raw: string): string | null {
  const t = raw.trim();
  let m = /^(\d{4})[-./]?(\d{2})[-./]?(\d{2})\b/.exec(t);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return `${m[1]}-${m[2]}-${m[3]}`;
    return null;
  }
  m = /^(\d{9,11})$/.exec(t);
  if (m) {
    const date = new Date(Number(m[1]) * 1000);
    const y = date.getUTCFullYear();
    return y >= 2000 && y <= 2100 ? date.toISOString().slice(0, 10) : null;
  }
  return null;
}

export function firstNumber(text: string): number | null {
  const m = /-?\d+(?:\.\d+)?/.exec(text.replace(/,/g, ''));
  return m ? Number(m[0]) : null;
}
