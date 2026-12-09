/**
 * 분석 워커 수명 관리. 분석마다 새 워커를 만들고, 끝나거나 취소되면 terminate() 해서
 * 압축 해제 버퍼 등 메모리를 즉시 돌려받는다 (iOS Safari 메모리 한도 대비).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import AnalyzerWorker from '../worker/analyzer.worker.ts?worker&inline';
import type { HardwareReport } from '../parsers/types';
import type { AnalyzeProgress, InputFile } from '../worker/pipeline';
import type { WorkerRequest, WorkerResponse } from '../worker/protocol';

export type AnalyzerState =
  | { status: 'idle' }
  | { status: 'running'; label: string; progress: AnalyzeProgress | null; startedAt: number }
  | { status: 'done'; report: HardwareReport }
  | { status: 'error'; label: string; message: string };

export function useAnalyzer() {
  const [state, setState] = useState<AnalyzerState>({ status: 'idle' });
  const workerRef = useRef<Worker | null>(null);

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const run = useCallback(
    (request: WorkerRequest, label: string) => {
      stop();
      let worker: Worker;
      try {
        worker = new AnalyzerWorker();
      } catch (e) {
        setState({ status: 'error', label, message: `분석 작업을 시작하지 못했습니다: ${e instanceof Error ? e.message : String(e)}` });
        return;
      }
      workerRef.current = worker;
      setState({ status: 'running', label, progress: null, startedAt: performance.now() });

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        if (workerRef.current !== worker) return;
        const msg = event.data;
        if (msg.type === 'progress') {
          setState((s) => (s.status === 'running' ? { ...s, progress: msg.progress } : s));
        } else if (msg.type === 'result') {
          stop();
          setState({ status: 'done', report: msg.report });
        } else {
          stop();
          setState({ status: 'error', label, message: msg.message });
        }
      };
      worker.onerror = (event) => {
        if (workerRef.current !== worker) return;
        event.preventDefault();
        stop();
        setState({ status: 'error', label, message: event.message || '분석 중 알 수 없는 오류가 발생했습니다.' });
      };
      worker.postMessage(request);
    },
    [stop],
  );

  const analyzeArchive = useCallback((file: File) => run({ type: 'archive', file }, file.name), [run]);
  const analyzeFiles = useCallback(
    (files: InputFile[], label: string, demo = false) => run({ type: 'files', files, label, demo }, label),
    [run],
  );
  const cancel = useCallback(() => {
    stop();
    setState({ status: 'idle' });
  }, [stop]);
  const fail = useCallback((label: string, message: string) => {
    stop();
    setState({ status: 'error', label, message });
  }, [stop]);
  const reset = cancel;

  return { state, analyzeArchive, analyzeFiles, cancel, reset, fail };
}
