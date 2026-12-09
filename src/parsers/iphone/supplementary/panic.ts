/**
 * panic-full-*.ips (커널 패닉 기록) 앞부분에서 발생 시각과 원인 한 줄만 꺼낸다.
 *
 * 형식: 첫 줄은 JSON 헤더({"bug_type":"210","timestamp":"2026-11-28 03:15:22.00 +0900",…}),
 * 그 뒤 본문 JSON 에 "panicString" : "panic(cpu 4 caller 0x…): 원인\n…" 이 들어 있다.
 * 본문 전체를 JSON 으로 파싱하지 않는다(수 MB · 형식 변화). indexOf 로 키를 찾고 문자열만 직접 읽는다.
 */
import { cleanPanicReason } from '../../common/misc';
import type { Evidence } from '../../common/types';
import { parseTimestamp } from '../metrics';

/** 패닉 파일에서 읽는 앞부분 상한 */
export const PANIC_HEAD_BYTES = 256 * 1024;
const MAX_STRING = 4000;

export interface PanicRecord {
  file: string;
  /** 로그 원문 시각 ('2026-11-28 03:15:22 +0900') — 없으면 파일 이름 날짜 */
  time: string | null;
  /** 정렬용 epoch ms */
  sortKey: number | null;
  reason: string | null;
  evidence: Evidence;
}

/** JSON 문자열 리터럴 본문을 직접 읽는다 (닫는 따옴표 또는 상한까지). */
function readJsonString(text: string, start: number): string {
  let out = '';
  for (let i = start; i < text.length && out.length < MAX_STRING; i++) {
    const ch = text[i];
    if (ch === '"') break;
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = text[++i];
    if (next === 'n') out += '\n';
    else if (next === 't') out += '\t';
    else if (next === 'u') {
      const code = parseInt(text.slice(i + 1, i + 5), 16);
      if (Number.isFinite(code)) out += String.fromCharCode(code);
      i += 4;
    } else if (next !== undefined) out += next;
  }
  return out;
}

/** 'panic-full-2026-11-28-031522.0002.ips' → '2026-11-28 03:15:22' */
function timeFromName(name: string): string | null {
  const m = /(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name);
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : null;
}

/** panicString 첫 줄에서 'panic(cpu 4 caller 0x…): ' 머리를 떼고 원인만 남긴다. */
export function panicReason(panicString: string): string | null {
  const firstLine = panicString.split('\n').find((l) => l.trim()) ?? '';
  if (!firstLine) return null;
  const head = firstLine.indexOf('): ');
  const body = head !== -1 && head < 120 && firstLine.startsWith('panic(') ? firstLine.slice(head + 3) : firstLine;
  const reason = cleanPanicReason(body);
  return reason || null;
}

export function parsePanicHead(file: string, text: string): PanicRecord {
  const name = file.split('/').pop() ?? file;
  const newline = text.indexOf('\n');
  const headerLine = (newline === -1 ? text : text.slice(0, newline)).slice(0, 8192);
  let time: string | null = null;
  try {
    const header: unknown = JSON.parse(headerLine);
    if (header && typeof header === 'object' && !Array.isArray(header)) {
      const ts = (header as { timestamp?: unknown }).timestamp;
      if (typeof ts === 'string') time = ts.replace(/\.\d+(?=\s|$)/, '').trim();
    }
  } catch {
    time = null;
  }
  time ??= timeFromName(name);

  let reason: string | null = null;
  let evidenceText = headerLine.slice(0, 200);
  const key = text.indexOf('"panicString"');
  if (key !== -1) {
    const colon = text.indexOf(':', key + 13);
    const quote = colon === -1 ? -1 : text.indexOf('"', colon + 1);
    if (quote !== -1 && quote - colon < 16) {
      reason = panicReason(readJsonString(text, quote + 1));
      if (reason) evidenceText = `"panicString" : "${reason}"`;
    }
  }
  const sortKey = time ? parseTimestamp(time) : null;
  return { file, time, sortKey, reason, evidence: { file, line: null, text: evidenceText, context: 'panicString (첫 줄)' } };
}
