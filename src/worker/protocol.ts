import type { HardwareReport } from '../parsers/common/types';
import type { AnalyzeProgress, InputFile } from './pipeline';

export type WorkerRequest =
  | { type: 'iphone-archive'; file: File }
  | { type: 'iphone-files'; files: InputFile[]; label: string; demo?: boolean }
  | { type: 'galaxy-zip'; file: File }
  | { type: 'galaxy-files'; files: InputFile[]; label: string; demo?: boolean };

export type WorkerResponse =
  | { type: 'progress'; progress: AnalyzeProgress }
  | { type: 'result'; report: HardwareReport }
  | { type: 'error'; message: string };
