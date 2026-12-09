import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MaskContext } from './components/common/mask';
import { Dashboard } from './components/dashboard/Dashboard';
import { CopyFallbackModal } from './components/help/CopyFallbackModal';
import { GuideModal } from './components/help/GuideModal';
import { InputPanel } from './components/input/InputPanel';
import { ErrorPanel, ProgressPanel } from './components/input/ProgressPanel';
import { Toasts, type ToastItem } from './components/shell/Toasts';
import { TopBar } from './components/shell/TopBar';
import { demoInputFiles, DEMO_ROOT } from './fixtures/demoFiles';
import { useAnalyzer } from './hooks/useAnalyzer';
import { usePwaStatus } from './hooks/usePwaStatus';
import { useTheme } from './hooks/useTheme';
import { copyText } from './lib/clipboard';
import type { AnalysisRequest } from './lib/fileInputs';
import { createMasker } from './lib/mask';
import { buildSummaryText } from './lib/summary';
import { applyUpdate, dismissUpdate } from './pwa/registerPwa';

/** 라우터 없이 상태만으로 화면을 바꾸는 단일 화면 앱: 입력 → 진행 → 대시보드 */
export function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const analyzer = useAnalyzer();
  const pwa = usePwaStatus();
  const [masked, setMasked] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);
  const mainRef = useRef<HTMLElement>(null);

  const { state } = analyzer;
  const report = state.status === 'done' ? state.report : null;

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>, ttl = 3200) => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { ...toast, id }]);
    if (ttl > 0) window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ttl);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // 새 버전 알림 (registerType: 'prompt')
  useEffect(() => {
    if (!pwa.needRefresh) return;
    const id = ++toastId.current;
    setToasts((t) => [
      ...t,
      {
        id,
        icon: 'refresh',
        message: '새 버전이 준비되었습니다.',
        actions: [
          { label: '나중에', onClick: () => { dismissUpdate(); dismissToast(id); } },
          { label: '새로고침', primary: true, onClick: () => void applyUpdate() },
        ],
      },
    ]);
  }, [pwa.needRefresh, dismissToast]);

  // 화면이 바뀌면 맨 위로 (모바일에서 결과가 아래에 묻히지 않게)
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.status]);

  const masker = useMemo(() => createMasker(report?.sensitiveValues ?? [], masked), [report, masked]);

  const onRequest = useCallback(
    (req: AnalysisRequest) => {
      if (req.kind === 'archive') analyzer.analyzeArchive(req.file);
      else analyzer.analyzeFiles(req.files, req.label);
    },
    [analyzer],
  );

  const onEmpty = useCallback(
    (scanned: number) =>
      analyzer.fail(
        scanned ? `파일 ${scanned}개` : '선택한 항목',
        '분석할 수 있는 파일이 없습니다. sysdiagnose_….tar.gz 압축 파일, 또는 IODeviceTree.txt · IOService.txt · Analytics-*.ips.ca.synced 같은 로그 파일을 넣어 주세요.',
      ),
    [analyzer],
  );

  const onDemo = useCallback(() => analyzer.analyzeFiles(demoInputFiles(), `${DEMO_ROOT} (데모)`, true), [analyzer]);

  const onCopy = useCallback(async () => {
    if (!report) return;
    const text = buildSummaryText(report);
    const result = await copyText(text);
    if (result === 'failed') setManualCopy(text);
    else pushToast({ icon: 'check', message: '요약을 복사했습니다. 시리얼은 가려진 상태로 복사됩니다.' });
  }, [report, pushToast]);

  const onNew = useCallback(() => {
    analyzer.reset();
    setMasked(true);
  }, [analyzer]);

  return (
    <MaskContext.Provider value={masker}>
      <div className="flex min-h-dvh flex-col">
        <TopBar theme={theme} onToggleTheme={toggleTheme} onHelp={() => setGuideOpen(true)} onHome={onNew} />
        <main ref={mainRef} className="safe-x mx-auto w-full max-w-[1240px] flex-1 pt-5 pb-10 sm:pt-7">
          {state.status === 'idle' ? (
            <InputPanel onRequest={onRequest} onEmpty={onEmpty} onDemo={onDemo} onGuide={() => setGuideOpen(true)} />
          ) : state.status === 'running' ? (
            <ProgressPanel label={state.label} progress={state.progress} onCancel={analyzer.cancel} />
          ) : state.status === 'error' ? (
            <ErrorPanel label={state.label} message={state.message} onBack={onNew} onGuide={() => setGuideOpen(true)} />
          ) : (
            <Dashboard report={state.report} masked={masked} onToggleMask={() => setMasked((m) => !m)} onCopy={onCopy} onNew={onNew} />
          )}
        </main>
        <footer className="safe-x safe-bottom mx-auto w-full max-w-[1240px] border-t border-line pt-4 text-[11.5px] leading-[1.6] text-muted">
          <p>
            모든 분석은 이 기기의 브라우저 안에서만 실행됩니다. 외부 서버·분석 도구·CDN 을 쓰지 않습니다. 부품 제조사 표시는 로그 표기 또는
            공개 코드표 기반이며 Apple 의 공식 정보가 아닙니다.
          </p>
        </footer>
      </div>
      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      <CopyFallbackModal text={manualCopy} onClose={() => setManualCopy(null)} />
      <Toasts items={toasts} onDismiss={dismissToast} />
    </MaskContext.Provider>
  );
}
