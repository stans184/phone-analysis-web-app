import type { HardwareReport } from '../parsers/types';
import type { AnalyzeProgress, InputFile } from './pipeline';

export type WorkerRequest =
  | { type: 'archive'; file: File }
  | { type: 'files'; files: InputFile[]; label: string; demo?: boolean };

export type WorkerResponse =
  | { type: 'progress'; progress: AnalyzeProgress }
  | { type: 'result'; report: HardwareReport }
  | { type: 'error'; message: string };
