import type { ReactNode } from 'react';
import { Modal } from '../common/Modal';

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

export function GuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} eyebrow="How to extract" title="로그 추출 방법">
      <div className="space-y-7">
        <section>
          <h3 className="text-[12px] font-bold tracking-wide text-accent">방법 A · sysdiagnose (가장 많은 정보)</h3>
          <ol className="mt-3 space-y-4">
            <Step n="01" title="sysdiagnose 만들기">
              볼륨 올리기 · 볼륨 내리기 · 측면 버튼을 <Path>동시에 1~1.5초</Path> 눌렀다 뗍니다. 짧은 진동이 오면 시작된 것이고,
              완료까지 약 5~10분 걸립니다. (스크린샷이 찍히면 너무 짧게 누른 것입니다.)
            </Step>
            <Step n="02" title="파일 찾기">
              <Path>설정 › 개인정보 보호 및 보안 › 분석 및 향상 › 분석 데이터</Path> 목록에서{' '}
              <span className="mono text-[12px]">sysdiagnose_….tar.gz</span> 를 찾습니다.
            </Step>
            <Step n="03" title="파일 넘기기">
              공유 버튼으로 <Path>파일 앱에 저장</Path>하거나 AirDrop 으로 컴퓨터에 보낸 뒤, 이 화면에서{' '}
              <Path>압축 파일 선택</Path>으로 엽니다. 아이폰 Safari 에서도 그대로 열 수 있습니다.
            </Step>
          </ol>
        </section>

        <section>
          <h3 className="text-[12px] font-bold tracking-wide text-accent">방법 B · Analytics 파일 (배터리만)</h3>
          <ol className="mt-3 space-y-4">
            <Step n="01" title="분석 데이터 켜기">
              <Path>설정 › 개인정보 보호 및 보안 › 분석 및 향상 › iPhone 분석 공유</Path>가 켜져 있어야 하루 한 번 파일이 쌓입니다.
            </Step>
            <Step n="02" title="파일 공유">
              <Path>분석 데이터</Path>에서 가장 최근 <span className="mono text-[12px]">Analytics-YYYY-MM-DD-….ips.ca.synced</span> 를 열어
              공유 › 파일 앱에 저장 후 <Path>개별 파일 선택</Path>으로 엽니다.
            </Step>
          </ol>
        </section>

        <section className="rounded-xl bg-surface-2 p-4 text-[13px] leading-[1.65] text-ink-2 ring-1 ring-line">
          <p className="font-bold text-ink">알아 둘 점</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            <li>sysdiagnose 에는 기기 시리얼 등 개인 정보가 들어 있습니다. 이 도구는 파일을 외부로 보내지 않지만, 파일 자체는 신뢰할 수 있는 곳에만 공유하세요.</li>
            <li>
              부품 제조사는 시리얼 앞 코드로 추정하는 값이 많습니다. <b className="font-semibold text-ink">추정</b> 표시가 있는 항목은 수리 커뮤니티
              코드표 기반이며 공식 자료가 아닙니다.
            </li>
            <li>iOS 26 이후 일부 기기는 패널 시리얼이 로그에 남지 않아 디스플레이 제조사를 판별할 수 없습니다.</li>
            <li>압축을 푼 폴더를 넣을 때는 ioreg 폴더의 IODeviceTree.txt · IOService.txt 가 가장 중요합니다.</li>
          </ul>
        </section>
      </div>
    </Modal>
  );
}
