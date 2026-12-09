/**
 * 분석 워커 수명 관리. 분석마다 새 워커를 만들고, 끝나거나 취소되면 terminate() 해서
 * 압축 해제 버퍼 등 메모리를 즉시 돌려받는다 (모바일 브라우저 메모리 한도 대비).
 * 결과는 이 상태(메모리)에만 있고 저장소에 남기지 않는다.
 *
 * 워커는 별도 파일(같은 출처)로 띄운다 — Blob URL 을 만들지 않으므로 해제할 URL 도 남지 않는다.
 * 모바일에서 메모리 부족으로 워커가 소리 없이 죽으면 error 이벤트가 오지 않을 수 있어,
 * 일정 시간 아무 메시지가 없으면 멈춘 것으로 보고 오류 화면으로 돌린다 (무한 로딩 방지).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AnalysisRequest } from '../lib/detect';
import type { HardwareReport, Platform } from '../parsers/common/types';
import AnalyzerWorker from '../worker/analyzer.worker.ts?worker';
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

/** 이 시간 동안 워커에서 아무 메시지(진행률 포함)가 없으면 멈춘 것으로 본다 */
export const STALL_TIMEOUT_MS = 60_000;
const STALL_CHECK_MS = 5_000;
const STALL_MESSAGE =
  '분석이 60초 동안 응답하지 않아 중단했습니다. 기기 메모리가 부족했을 수 있습니다. 다른 앱을 닫고 다시 시도하거나, 압축을 푼 폴더에서 필요한 파일만 골라 넣어 주세요.';

export function useAnalyzer() {
  const [state, setState] = useState<AnalyzerState>({ status: 'idle' });
  const workerRef = useRef<Worker | null>(null);
  const watchdogRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (watchdogRef.current !== null) {
      window.clearInterval(watchdogRef.current);
      watchdogRef.current = null;
    }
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

      let lastMessage = performance.now();
      watchdogRef.current = window.setInterval(() => {
        if (workerRef.current !== worker) return;
        // 탭이 숨겨진 동안은 타이머가 늦게 돌 수 있어, 보이는 상태에서만 판단한다.
        if (document.visibilityState !== 'visible') {
          lastMessage = performance.now();
          return;
        }
        if (performance.now() - lastMessage > STALL_TIMEOUT_MS) {
          stop();
          setState({ status: 'error', label, message: STALL_MESSAGE });
        }
      }, STALL_CHECK_MS);

      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        if (workerRef.current !== worker) return;
        lastMessage = performance.now();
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
        setState({ status: 'error', label, message: event.message || '분석 작업을 불러오거나 실행하지 못했습니다. 페이지를 새로고침한 뒤 다시 시도해 주세요.' });
      };
      worker.onmessageerror = () => {
        if (workerRef.current !== worker) return;
        stop();
        setState({ status: 'error', label, message: '분석 결과를 화면으로 옮기지 못했습니다. 다시 시도해 주세요.' });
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
