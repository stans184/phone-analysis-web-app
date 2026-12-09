/**
 * 분석 워커 수명 관리. 분석마다 새 워커를 만들고, 끝나거나 취소되면 terminate() 해서
 * 압축 해제 버퍼 등 메모리를 즉시 돌려받는다 (모바일 브라우저 메모리 한도 대비).
 * 결과는 이 상태(메모리)에만 있고 저장소에 남기지 않는다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalysisRequest } from '../lib/detect';
import type { HardwareReport, Platform } from '../parsers/common/types';
import AnalyzerWorker from '../worker/analyzer.worker.ts?worker&inline';
import type { AnalyzeProgress } from '../worker/pipeline';
import type { WorkerRequest, WorkerResponse } from '../worker/protocol';

export type AnalyzerState =
  | { status: 'idle' }
  | { status: 'running'; label: string; platform: Platform; progress: AnalyzeProgress | null; startedAt: number }
  | { status: 'done'; report: HardwareReport }
  | { status: 'error'; label: string; message: string };

function toWorkerRequest(req: AnalysisRequest, demo: boolean): WorkerRequest {
  if (req.platform === 'iphone') {
    return req.kind === 'archive' ? { type: 'iphone-archive', file: req.file } : { type: 'iphone-files', files: req.files, label: req.label, demo };
  }
  return req.kind === 'zip' ? { type: 'galaxy-zip', file: req.file } : { type: 'galaxy-files', files: req.files, label: req.label, demo };
}

export function useAnalyzer() {
  const [state, setState] = useState<AnalyzerState>({ status: 'idle' });
  const workerRef = useRef<Worker | null>(null);

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const analyze = useCallback(
    (req: AnalysisRequest, demo = false) => {
      stop();
      const { label } = req;
      let worker: Worker;
      try {
        worker = new AnalyzerWorker();
      } catch (e) {
        setState({ status: 'error', label, message: `분석 작업을 시작하지 못했습니다: ${e instanceof Error ? e.message : String(e)}` });
        return;
      }
      workerRef.current = worker;
      setState({ status: 'running', label, platform: req.platform, progress: null, startedAt: performance.now() });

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
      worker.postMessage(toWorkerRequest(req, demo));
    },
    [stop],
  );

  const cancel = useCallback(() => {
    stop();
    setState({ status: 'idle' });
  }, [stop]);
  const fail = useCallback(
    (label: string, message: string) => {
      stop();
      setState({ status: 'error', label, message });
    },
    [stop],
  );

  return { state, analyze, cancel, reset: cancel, fail };
}
