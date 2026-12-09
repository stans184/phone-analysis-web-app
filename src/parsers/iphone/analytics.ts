import { forEachLine } from '../common/lineSplitter';
import {
  dateFromFileName,
  excerptAround,
  metricKeyOf,
  parseTimestamp,
  scanMetricText,
  type MetricSample,
} from './metrics';
import type { Evidence } from '../common/types';

export interface AnalyticsResult {
  file: string;
  samples: MetricSample[];
  osVersion?: { version: string | null; build: string | null; evidence: Evidence };
  productType?: { value: string; evidence: Evidence };
  lines: number;
  jsonLines: number;
  badLines: number;
}

const MODEL_ID = /^(iPhone|iPad|iPod)\d+,\d+$/;
const MAX_WALK_DEPTH = 8;

/**
 * Analytics-*.ips.ca.synced (NDJSON) 스캐너.
 * 각 줄을 JSON 으로 파싱해 배터리 수치를 재귀 탐색하고, 실패한 줄은 정규식으로 다시 훑는다.
 */
export class AnalyticsScanner {
  private readonly file: string;
  private readonly fileDate: number | null;
  private headerTimestamp: number | null = null;
  private readonly result: AnalyticsResult;

  constructor(file: string) {
    this.file = file;
    this.fileDate = dateFromFileName(file);
    this.result = { file, samples: [], lines: 0, jsonLines: 0, badLines: 0 };
  }

  push(line: string, lineNo: number): void {
    this.result.lines = lineNo;
    const trimmed = line.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('{')) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        parsed = undefined;
      }
      if (parsed && typeof parsed === 'object') {
        this.result.jsonLines++;
        this.handleObject(parsed as Record<string, unknown>, line, lineNo);
        return;
      }
    }
    this.result.badLines++;
    this.scanFallback(line, lineNo);
  }

  finish(): AnalyticsResult {
    return this.result;
  }

  private handleObject(obj: Record<string, unknown>, line: string, lineNo: number): void {
    // 헤더(첫 줄): {"bug_type":"211","os_version":"iPhone OS 18.1 (22B83)","timestamp":"..."}
    if (typeof obj.os_version === 'string' && !this.result.osVersion) {
      const m = /([\d.]+)\s*\(([0-9A-Za-z]+)\)/.exec(obj.os_version);
      this.result.osVersion = {
        version: m?.[1] ?? null,
        build: m?.[2] ?? null,
        evidence: this.evidence(line, lineNo, 'os_version'),
      };
      this.headerTimestamp = parseTimestamp(obj.timestamp);
    }
    if (!this.result.productType) {
      for (const k of ['product', 'modelCode', 'model', 'product_type', 'machine']) {
        const v = obj[k];
        if (typeof v === 'string' && MODEL_ID.test(v)) {
          this.result.productType = { value: v, evidence: this.evidence(line, lineNo, k) };
          break;
        }
      }
    }

    const message = (obj.message && typeof obj.message === 'object' ? obj.message : {}) as Record<string, unknown>;
    // 배터리 레코드는 last_value_UpdateTime(UTC epoch 초)에 측정 시각을 남긴다.
    const timestamp =
      parseTimestamp(message.last_value_UpdateTime) ??
      parseTimestamp(obj.timestamp) ??
      parseTimestamp(message.timestamp) ??
      this.headerTimestamp ??
      this.fileDate;
    const recordName = typeof obj.name === 'string' ? obj.name : '';
    const batteryRecord = /BatteryConfigValueHistogram|battery/i.test(recordName);

    this.walk(obj, 0, (key, value) => {
      const metric = metricKeyOf(key);
      if (!metric) return;
      const num = typeof value === 'number' ? value : typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : NaN;
      if (!Number.isFinite(num)) return; // null 값은 건너뛴다
      const evidence = this.evidence(line, lineNo, key);
      if (recordName) evidence.context = `레코드: ${recordName}`;
      this.result.samples.push({
        key: metric,
        value: num,
        timestamp,
        order: lineNo,
        rank: batteryRecord || /^last_value_/i.test(key) ? 1 : 0,
        evidence,
      });
    });
  }

  private walk(node: unknown, depth: number, visit: (key: string, value: unknown) => void): void {
    if (depth > MAX_WALK_DEPTH || node === null || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) this.walk(item, depth + 1, visit);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (value !== null && typeof value === 'object') this.walk(value, depth + 1, visit);
      else visit(key, value);
    }
  }

  private scanFallback(line: string, lineNo: number): void {
    for (const hit of scanMetricText(line)) {
      this.result.samples.push({
        key: hit.key,
        value: hit.value,
        timestamp: this.headerTimestamp ?? this.fileDate,
        order: lineNo,
        evidence: this.evidence(line, lineNo, hit.rawKey),
      });
    }
  }

  private evidence(line: string, lineNo: number, key: string): Evidence {
    return { file: this.file, line: lineNo, text: excerptAround(line, `"${key}"`) };
  }
}

export function scanAnalyticsText(file: string, text: string): AnalyticsResult {
  const scanner = new AnalyticsScanner(file);
  forEachLine(text, (l, n) => scanner.push(l, n));
  return scanner.finish();
}
