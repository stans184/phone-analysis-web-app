/**
 * 분석 Web Worker. 메인 스레드에는 진행률과 최종 보고서만 보낸다 (원본 바이트는 보내지 않음).
 * 취소는 메인 스레드가 worker.terminate() 로 처리한다 — 메모리가 즉시 회수된다.
 */
import { analyzeArchive, analyzeFiles, analyzeGalaxyFiles, analyzeGalaxyZip, type AnalyzeProgress } from './pipeline';
import type { WorkerRequest, WorkerResponse } from './protocol';

interface WorkerScope {
  postMessage(message: WorkerResponse): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  addEventListener(type: 'unhandledrejection', listener: (event: PromiseRejectionEvent) => void): void;
}

// 워커 전역 객체(DedicatedWorkerGlobalScope)는 DOM lib 에 없어 필요한 부분만 좁혀 쓴다.
const scope = self as unknown as WorkerScope;

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// 처리하지 못한 비동기 오류도 화면에 오류로 알린다 (무한 로딩 방지).
scope.addEventListener('unhandledrejection', (event) => {
  event.preventDefault();
  scope.postMessage({ type: 'error', message: `분석 중 오류가 발생했습니다: ${messageOf(event.reason)}` });
});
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
    scope.postMessage({ type: 'error', message: messageOf(e) });
  }
};
