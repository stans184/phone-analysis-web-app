import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MaskContext } from './components/common/mask';
import { CopyFallbackModal } from './components/help/CopyFallbackModal';
import { GuideModal } from './components/help/GuideModal';
import { ErrorPanel, ProgressPanel } from './components/input/ProgressPanel';
import { Landing } from './components/landing/Landing';
import { ResultView } from './components/result/ResultView';
import { ErrorBoundary } from './components/shell/ErrorBoundary';
import { Toasts, type ToastItem } from './components/shell/Toasts';
import { TopBar } from './components/shell/TopBar';
import { demoInputFiles, DEMO_ROOT } from './fixtures/demoFiles';
import { galaxyDemoInputFiles, GALAXY_DEMO_LABEL } from './fixtures/galaxyDemoFiles';
import { useAnalyzer } from './hooks/useAnalyzer';
import { usePwaStatus } from './hooks/usePwaStatus';
import { useTheme } from './hooks/useTheme';
import { copyText } from './lib/clipboard';
import { PLATFORM_LABEL, type Detection } from './lib/detect';
import { createMasker } from './lib/mask';
import { defaultPlatform } from './lib/platform';
import { buildSummaryText } from './lib/summary';
import type { Platform } from './parsers/common/types';
import { applyUpdate, dismissUpdate } from './pwa/registerPwa';

const EMPTY_MESSAGE: Record<Platform, string> = {
  iphone:
    '분석할 수 있는 파일이 없습니다. sysdiagnose_….tar.gz 압축 파일, 또는 IODeviceTree.txt · IOService.txt · Analytics-*.ips.ca.synced 같은 로그 파일을 넣어 주세요.',
  galaxy: '분석할 수 있는 파일이 없습니다. 버그 신고로 만든 bugreport-….zip, 또는 dumpState_….log · dumpstate-….txt 같은 텍스트 로그를 넣어 주세요.',
};

/** 라우터 없이 상태만으로 화면을 바꾸는 앱: 랜딩 → 진행 → 한 화면 결과 */
export function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const analyzer = useAnalyzer();
  const pwa = usePwaStatus();
  const [platform, setPlatform] = useState<Platform>(defaultPlatform);
  const [masked, setMasked] = useState(true);
  const [guideOpen, setGuideOpen] = useState(false);
  const [manualCopy, setManualCopy] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastId = useRef(0);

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
          {
            label: '나중에',
            onClick: () => {
              dismissUpdate();
              dismissToast(id);
            },
          },
          { label: '새로고침', primary: true, onClick: () => void applyUpdate() },
        ],
      },
    ]);
  }, [pwa.needRefresh, dismissToast]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [state.status]);

  // 결과 화면은 100dvh 한 화면: 문서 스크롤을 잠가 주소창 접힘 등으로 흔들리지 않게 한다.
  useEffect(() => {
    document.documentElement.classList.toggle('result-mode', state.status === 'done');
  }, [state.status]);

  const masker = useMemo(() => createMasker(report?.sensitiveValues ?? [], masked), [report, masked]);

  const onDetected = useCallback(
    (d: Detection) => {
      if (d.kind === 'empty') {
        analyzer.fail(d.scanned ? `파일 ${d.scanned}개` : '선택한 항목', EMPTY_MESSAGE[platform]);
        return;
      }
      if (d.kind === 'mixed') {
        analyzer.fail(`파일 ${d.scanned}개`, 'iPhone 로그와 Galaxy 로그가 섞여 있습니다. 한 기기의 파일만 넣어 주세요.');
        return;
      }
      if (d.platform !== platform) {
        setPlatform(d.platform);
        pushToast({ icon: 'refresh', message: `${PLATFORM_LABEL[d.platform]} 로그로 인식해 ${PLATFORM_LABEL[d.platform]} 모드로 분석합니다.` }, 4200);
      }
      analyzer.analyze(d);
    },
    [analyzer, platform, pushToast],
  );

  const onDemo = useCallback(() => {
    if (platform === 'galaxy') analyzer.analyze({ platform: 'galaxy', kind: 'files', files: galaxyDemoInputFiles(), label: GALAXY_DEMO_LABEL }, true);
    else analyzer.analyze({ platform: 'iphone', kind: 'files', files: demoInputFiles(), label: `${DEMO_ROOT} (데모)` }, true);
  }, [analyzer, platform]);

  const onCopy = useCallback(async () => {
    if (!report) return;
    const text = buildSummaryText(report);
    const result = await copyText(text);
    if (result === 'failed') setManualCopy(text);
    else pushToast({ icon: 'check', message: '요약을 복사했습니다. 시리얼은 가려진 상태로 복사됩니다.' });
  }, [report, pushToast]);

  const onNew = useCallback(() => {
    if (report) setPlatform(report.platform);
    analyzer.reset();
    setMasked(true);
  }, [analyzer, report]);

  const openGuide = useCallback(() => setGuideOpen(true), []);

  return (
    <MaskContext.Provider value={masker}>
      {state.status === 'done' ? (
        <ErrorBoundary onReset={onNew}>
          <ResultView
            report={state.report}
            masked={masked}
            theme={theme}
            onToggleMask={() => setMasked((m) => !m)}
            onToggleTheme={toggleTheme}
            onCopy={onCopy}
            onNew={onNew}
            onGuide={openGuide}
          />
        </ErrorBoundary>
      ) : (
        <div className="flex min-h-dvh flex-col">
          <TopBar theme={theme} onToggleTheme={toggleTheme} onHelp={openGuide} onHome={onNew} />
          <main className="safe-x mx-auto w-full max-w-[1240px] flex-1 pt-4 pb-10 sm:pt-7">
            {state.status === 'idle' ? (
              <Landing platform={platform} onPlatform={setPlatform} onDetected={onDetected} onDemo={onDemo} onGuide={openGuide} />
            ) : state.status === 'running' ? (
              <ProgressPanel label={state.label} progress={state.progress} onCancel={analyzer.cancel} />
            ) : (
              <ErrorPanel label={state.label} message={state.message} onBack={onNew} onGuide={openGuide} />
            )}
          </main>
          <footer className="safe-x safe-bottom mx-auto w-full max-w-[1240px] border-t border-line pt-4 text-[11.5px] leading-[1.6] text-muted">
            <p>
              모든 분석은 이 기기의 브라우저 안에서만 실행됩니다. 외부 서버·분석 도구·CDN 을 쓰지 않습니다. 부품 제조사 표시는 로그 표기 또는 공개 코드표·부품 번호 규칙
              기반이며 Apple · Samsung 의 공식 정보가 아닙니다.
            </p>
          </footer>
        </div>
      )}
      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} platform={report?.platform ?? platform} />
      <CopyFallbackModal text={manualCopy} onClose={() => setManualCopy(null)} />
      <Toasts items={toasts} onDismiss={dismissToast} />
    </MaskContext.Provider>
  );
}
