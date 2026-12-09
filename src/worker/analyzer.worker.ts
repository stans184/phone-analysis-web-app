/**
 * 분석 Web Worker. 메인 스레드에는 진행률과 최종 보고서만 보낸다 (원본 바이트는 보내지 않음).
 * 취소는 메인 스레드가 worker.terminate() 로 처리한다 — 메모리가 즉시 회수된다.
 */
import { analyzeArchive, analyzeFiles, analyzeGalaxyFiles, analyzeGalaxyZip, type AnalyzeProgress } from './pipeline';
import type { WorkerRequest, WorkerResponse } from './protocol';

interface WorkerScope {
  postMessage(message: WorkerResponse): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;
const PROGRESS_INTERVAL_MS = 100;

scope.onmessage = async (event) => {
  const request = event.data;
  let lastPost = 0;
  const onProgress = (progress: AnalyzeProgress) => {
    const now = performance.now();
    if (progress.phase === 'reading' && now - lastPost < PROGRESS_INTERVAL_MS) return;
    lastPost = now;
    scope.postMessage({ type: 'progress', progress });
  };

  try {
    const report =
      request.type === 'iphone-archive'
        ? await analyzeArchive(request.file, request.file.name, onProgress)
        : request.type === 'iphone-files'
          ? await analyzeFiles(request.files, request.label, onProgress, { demo: request.demo })
          : request.type === 'galaxy-zip'
            ? await analyzeGalaxyZip(request.file, request.file.name, onProgress)
            : await analyzeGalaxyFiles(request.files, request.label, onProgress, { demo: request.demo });
    scope.postMessage({ type: 'result', report });
  } catch (e) {
    scope.postMessage({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
