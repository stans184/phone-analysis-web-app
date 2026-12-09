import { useEffect, useState, type ReactNode } from 'react';
import type { Platform } from '../../parsers/common/types';
import { Modal } from '../common/Modal';
import { DeviceGlyph } from '../landing/PlatformSelector';

function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <li className="grid grid-cols-[2rem_1fr] gap-3">
      <span className="mono grid size-8 place-items-center rounded-lg bg-ink text-[11px] font-bold text-bg">{n}</span>
      <div>
        <p className="text-[14.5px] font-bold tracking-tight">{title}</p>
        <div className="mt-1 text-[13.5px] leading-[1.65] text-ink-2">{children}</div>
      </div>
    </li>
  );
}

const Path = ({ children }: { children: ReactNode }) => <b className="font-semibold text-ink">{children}</b>;
const Mono = ({ children }: { children: ReactNode }) => <span className="mono text-[12px] text-ink">{children}</span>;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-[12px] font-bold tracking-wide text-accent">{title}</h3>
      <ol className="mt-3 space-y-4">{children}</ol>
    </section>
  );
}

function Notes({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-xl bg-surface-2 p-4 text-[13px] leading-[1.65] text-ink-2 ring-1 ring-line">
      <p className="font-bold text-ink">알아 둘 점</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-4">{children}</ul>
    </section>
  );
}

function IphoneGuide() {
  return (
    <div className="space-y-7">
      <Section title="방법 A · sysdiagnose (가장 많은 정보)">
        <Step n="01" title="sysdiagnose 만들기">
          볼륨 올리기 · 볼륨 내리기 · 측면 버튼을 <Path>동시에 1~1.5초</Path> 눌렀다 뗍니다. 짧은 진동이 오면 시작된 것이고, 완료까지 약 5~10분 걸립니다.
          (스크린샷이 찍히면 너무 짧게 누른 것입니다.)
        </Step>
        <Step n="02" title="파일 찾기">
          <Path>설정 › 개인정보 보호 및 보안 › 분석 및 향상 › 분석 데이터</Path> 목록에서 <Mono>sysdiagnose_….tar.gz</Mono> 를 찾습니다.
        </Step>
        <Step n="03" title="파일 넘기기">
          공유 버튼으로 <Path>파일 앱에 저장</Path>하거나 AirDrop 으로 컴퓨터에 보낸 뒤, 이 화면에서 <Path>압축 파일 선택</Path>으로 엽니다.
        </Step>
      </Section>
      <Section title="방법 B · Analytics 파일 (배터리만)">
        <Step n="01" title="분석 데이터 켜기">
          <Path>설정 › 개인정보 보호 및 보안 › 분석 및 향상 › iPhone 분석 공유</Path>가 켜져 있어야 하루 한 번 파일이 쌓입니다.
        </Step>
        <Step n="02" title="파일 공유">
          <Path>분석 데이터</Path>에서 가장 최근 <Mono>Analytics-YYYY-MM-DD-….ips.ca.synced</Mono> 를 열어 공유 › 파일 앱에 저장 후 <Path>개별 파일 선택</Path>으로 엽니다.
        </Step>
      </Section>
      <Notes>
        <li>sysdiagnose 에는 기기 시리얼 등 개인 정보가 들어 있습니다. 이 도구는 파일을 외부로 보내지 않지만, 파일 자체는 신뢰할 수 있는 곳에만 공유하세요.</li>
        <li>
          부품 제조사는 시리얼 앞 코드로 추정하는 값이 많습니다. <b className="font-semibold text-ink">추정</b> 표시가 있는 항목은 수리 커뮤니티 코드표 기반이며 공식 자료가 아닙니다.
        </li>
        <li>iOS 26 이후 일부 기기는 패널 시리얼이 로그에 남지 않아 디스플레이 제조사를 판별할 수 없습니다.</li>
      </Notes>
    </div>
  );
}

function GalaxyGuide() {
  return (
    <div className="space-y-7">
      <Section title="방법 ① · 개발자 옵션 › 버그 신고 (권장)">
        <Step n="01" title="개발자 옵션 켜기">
          <Path>설정 › 휴대전화 정보 › 소프트웨어 정보</Path>에서 <Path>빌드번호</Path>를 7번 누릅니다. (이미 켜져 있으면 건너뜁니다.)
        </Step>
        <Step n="02" title="전체 보고서 만들기">
          <Path>설정 › 개발자 옵션 › 버그 신고</Path>에서 <Path>전체 보고서</Path>를 고르고 <Path>신고</Path>를 누릅니다. 몇 분 뒤 알림이 오면 눌러 공유 ›{' '}
          <Path>내 파일에 저장</Path>합니다. 배터리 수명 값은 전체 보고서에 들어 있으므로 “대화형 보고서”보다 전체 보고서를 권장합니다.
        </Step>
        <Step n="03" title="파일 넣기">
          저장된 <Mono>bugreport-….zip</Mono> 을 이 화면의 <Path>bugreport 선택 (.zip)</Path>으로 엽니다. 압축을 풀 필요가 없습니다.
        </Step>
      </Section>
      <Section title="방법 ② · *#9900# SysDump">
        <Step n="01" title="SysDump 열기">
          <Path>전화 앱 키패드</Path>에 <Mono>*#9900#</Mono> 을 입력합니다.
        </Step>
        <Step n="02" title="로그 만들고 복사">
          <Path>Run dumpstate/logcat</Path> 을 실행해 끝날 때까지 기다린 뒤 <Path>Copy to sdcard</Path> 를 누릅니다. 메뉴 이름은 One UI 버전에 따라 조금 다를 수 있습니다.
        </Step>
        <Step n="03" title="파일 넣기">
          <Path>내 파일 › 내장 저장공간 › log</Path> 폴더의 <Mono>dumpState_….log</Mono> 를 <Path>텍스트 로그 선택</Path>으로 엽니다.
        </Step>
        <li className="ml-11 rounded-xl border border-dashed border-warning-ink/50 bg-[var(--warning-track)]/40 px-3 py-2 text-[12.5px] leading-[1.6] text-ink-2">
          <b className="font-semibold text-ink">보안 위험 자동 차단</b>(Auto Blocker)이 켜져 있으면 <Mono>*#9900#</Mono> 같은 서비스 코드가 막힐 수 있습니다.{' '}
          <Path>설정 › 보안 및 개인정보 보호 › 보안 위험 자동 차단</Path>을 잠시 끄고, 로그를 저장한 뒤 다시 켜 주세요.
        </li>
      </Section>
      <Notes>
        <li>bugreport 에는 계정·앱 목록·알림 내용 등 개인 정보가 많이 들어 있습니다. 이 도구는 하드웨어 관련 줄만 남기고 나머지는 읽는 즉시 버리며, 어디에도 보내지 않습니다.</li>
        <li>
          배터리 수명(<Mono>mSavedBatteryAsoc</Mono>)·사용량(<Mono>mSavedBatteryUsage</Mono>)의 의미는 삼성 공식 문서가 아닌 커뮤니티 분석에 따른 해석입니다. 사이클 수는 사용량 ÷ 100 으로 환산한{' '}
          <b className="font-semibold text-ink">추정</b>값입니다.
        </li>
        <li>패널·UFS·이미지 센서 제조사 중 부품 번호 규칙으로 고른 값은 <b className="font-semibold text-ink">추정</b>으로 표시합니다.</li>
      </Notes>
    </div>
  );
}

export function GuideModal({ open, onClose, platform }: { open: boolean; onClose: () => void; platform: Platform }) {
  const [tab, setTab] = useState<Platform>(platform);
  useEffect(() => {
    if (open) setTab(platform);
  }, [open, platform]);

  return (
    <Modal open={open} onClose={onClose} eyebrow="How to extract" title="로그 추출 방법">
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1 ring-1 ring-line" role="tablist" aria-label="기기 종류">
        {(['iphone', 'galaxy'] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            id={`guide-tab-${p}`}
            aria-selected={tab === p}
            aria-controls={`guide-panel-${p}`}
            data-testid={`guide-tab-${p}`}
            onClick={() => setTab(p)}
            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg text-[13.5px] font-bold transition-colors ${
              tab === p ? 'bg-surface text-ink shadow-sm ring-1 ring-line-strong' : 'text-ink-2 hover:text-ink'
            }`}
          >
            <DeviceGlyph platform={p} className="h-5 w-auto" />
            {p === 'iphone' ? 'iPhone' : 'Galaxy'}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`guide-panel-${tab}`} aria-labelledby={`guide-tab-${tab}`}>
        {tab === 'iphone' ? <IphoneGuide /> : <GalaxyGuide />}
      </div>
    </Modal>
  );
}
