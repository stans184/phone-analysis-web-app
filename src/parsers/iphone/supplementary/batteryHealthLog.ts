import { forEachLine } from '../../common/lineSplitter';
import { excerptAround, scanMetricText, type MetricSample } from '../metrics';

export interface BatteryLogResult {
  file: string;
  samples: MetricSample[];
}

/** BatteryHealth*.log: 형식이 고정돼 있지 않아 "Key: 값 / Key=값 / "Key": 값" 줄을 모두 훑는다. 뒤쪽 줄이 최신. */
export class BatteryLogScanner {
  readonly result: BatteryLogResult;
  constructor(file: string) {
    this.result = { file, samples: [] };
  }

  push(line: string, lineNo: number): void {
    for (const hit of scanMetricText(line)) {
      this.result.samples.push({
        key: hit.key,
        value: hit.value,
        timestamp: null,
        order: lineNo,
        evidence: { file: this.result.file, line: lineNo, text: excerptAround(line, hit.rawKey) },
      });
    }
  }
}

export function scanBatteryLogText(file: string, text: string): BatteryLogResult {
  const s = new BatteryLogScanner(file);
  forEachLine(text, (l, n) => s.push(l, n));
  return s.result;
}
