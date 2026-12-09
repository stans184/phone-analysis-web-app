import { useRef, useState, type DragEvent } from 'react';
import { supportsDeflateRaw } from '../../archive/zip';
import { detectRequest, type Detection } from '../../lib/detect';
import { inputFilesFromDrop, inputFilesFromList } from '../../lib/fileInputs';
import { archiveAccept, galaxyAccept, supportsDirectoryInput, supportsGzipStream } from '../../lib/platform';
import type { Platform } from '../../parsers/common/types';
import type { InputFile } from '../../worker/pipeline';
import { Icon, type IconName } from '../common/Icon';
import { Button } from '../common/ui';
import { PartsSchematic } from './PartsSchematic';
import { PlatformSelector } from './PlatformSelector';

const COPY: Record<Platform, { drop: string; files: string; size: string }> = {
  iphone: {
    drop: 'sysdiagnose 파일을 끌어다 놓기',
    files: 'sysdiagnose_….tar.gz 압축 파일, 압축을 푼 폴더, 또는 IODeviceTree.txt · IOService.txt · Analytics-*.ips.ca.synced',
    size: '200–600MB 아카이브도 필요한 파일만 골라 읽으면서 바로 버리므로 아이폰 Safari 에서도 분석할 수 있습니다.',
  },
  galaxy: {
    drop: 'bugreport 파일을 끌어다 놓기',
    files: '버그 신고로 만든 bugreport-….zip, 또는 *#9900# 으로 저장한 dumpState_….log · dumpstate-….txt',
    size: '수백 MB ZIP 이어도 본문 텍스트 하나만 골라 풀고, 하드웨어 줄만 남긴 채 나머지는 읽는 즉시 버립니다.',
  },
};

const TRUST: [IconName, string, string][] = [
  ['shield', '100% 브라우저 로컬', '파일은 이 기기 안에서만 열림'],
  ['server', '서버 전송 0건', '업로드·분석 도구·CDN 없음'],
  ['plane', '오프라인 PWA', '설치하면 비행기 모드 OK'],
];

export function Landing({
  platform,
  onPlatform,
  onDetected,
  onDemo,
  onGuide,
}: {
  platform: Platform;
  onPlatform: (p: Platform) => void;
  onDetected: (d: Detection) => void;
  onDemo: () => void;
  onGuide: () => void;
}) {
  const archiveRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const depth = useRef(0);
  const folder = supportsDirectoryInput();
  const copy = COPY[platform];
  const unsupported =
    platform === 'iphone' && !supportsGzipStream()
      ? '이 브라우저는 .tar.gz 스트리밍 해제를 지원하지 않습니다(iOS 16.4 이상 필요). 압축을 푼 폴더나 개별 파일은 분석할 수 있습니다.'
      : platform === 'galaxy' && !supportsDeflateRaw()
        ? '이 브라우저는 ZIP 압축 해제(deflate-raw)를 지원하지 않습니다. 최신 Chrome · 삼성 인터넷 · Safari 를 쓰거나, ZIP 안의 bugreport-….txt 를 꺼내 넣어 주세요.'
        : null;

  const submit = async (files: InputFile[]) => {
    setBusy(true);
    try {
      onDetected(await detectRequest(files));
    } finally {
      setBusy(false);
    }
  };

  const fromInput = (input: HTMLInputElement | null) => {
    if (!input?.files?.length) return;
    const files = inputFilesFromList(input.files);
    input.value = '';
    void submit(files);
  };

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    setBusy(true);
    try {
      const { files, scanned } = await inputFilesFromDrop(e.dataTransfer);
      onDetected(files.length ? await detectRequest(files) : { kind: 'empty', scanned });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid items-start gap-6 py-3 sm:py-6 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:py-12">
      <section className="rise-in">
        <p className="mono text-[10.5px] tracking-[0.22em] text-muted uppercase">sysdiagnose · bugreport · on-device</p>
        <h1 className="mt-2.5 text-[34px] leading-[1] font-extrabold tracking-[-0.045em] text-balance min-[400px]:text-[40px] sm:text-[56px]">
          폰 속 부품,
          <br />
          <span className="text-accent">로그</span>로 확인한다.
        </h1>
        <p className="mt-4 max-w-[34rem] text-[14.5px] leading-[1.65] text-ink-2 sm:text-[15.5px]">
          아이폰·갤럭시 진단 로그에서 디스플레이·배터리·메모리·스토리지·카메라 <b className="font-semibold text-ink">부품 제조사</b>와{' '}
          <b className="font-semibold text-ink">실제 배터리 수명</b>을 읽어 냅니다.
        </p>
        <ul className="mt-5 grid max-w-[34rem] grid-cols-3 gap-2 text-[12.5px]" aria-label="개인정보 보호">
          {TRUST.map(([icon, title, sub]) => (
            <li key={title} className="flex min-w-0 flex-col gap-1 rounded-xl bg-surface/70 p-2.5 ring-1 ring-line sm:flex-row sm:items-start sm:gap-2.5 sm:p-3">
              <Icon name={icon} className="size-[18px] shrink-0 text-accent sm:mt-0.5" />
              <span className="min-w-0">
                <b className="block leading-tight font-bold">{title}</b>
                <span className="hidden text-[11.5px] text-muted sm:block">{sub}</span>
              </span>
            </li>
          ))}
        </ul>
        <PartsSchematic className="mt-8 hidden h-[240px] w-auto max-w-full lg:block" />
      </section>

      <section
        className="rise-in flex flex-col gap-3 [animation-delay:90ms]"
        aria-label="분석할 파일 넣기"
        onDragEnter={(e) => {
          e.preventDefault();
          depth.current++;
          setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={() => {
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) setDragging(false);
        }}
        onDrop={onDrop}
      >
        <PlatformSelector value={platform} onChange={onPlatform} />

        <div
          data-testid="dropzone"
          data-platform={platform}
          className={`part-card relative overflow-hidden p-4 transition-[background-color,box-shadow] duration-150 sm:p-6 ${
            dragging ? 'bg-accent-soft shadow-[0_0_0_2px_var(--accent)]' : ''
          }`}
        >
          <div
            className={`flex flex-col items-center rounded-2xl border-[1.5px] border-dashed px-3 py-6 text-center transition-colors sm:py-8 ${
              dragging ? 'border-accent' : 'border-line-strong'
            }`}
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-ink text-bg">
              <Icon name="upload" className="size-6" />
            </span>
            <p className="mt-3 text-[16.5px] font-bold tracking-tight">{busy ? '파일을 살펴보는 중…' : dragging ? '여기에 놓으세요' : copy.drop}</p>
            <p className="mt-1.5 max-w-[26rem] text-[12.5px] leading-[1.55] text-muted">{copy.files}</p>

            <div className="mt-5 grid w-full max-w-[26rem] gap-2 sm:grid-cols-2">
              {platform === 'iphone' ? (
                <>
                  <Button variant="primary" icon="archive" onClick={() => archiveRef.current?.click()} className="sm:col-span-2">
                    압축 파일 선택 (.tar.gz)
                  </Button>
                  {folder ? (
                    <Button variant="ghost" icon="folder" onClick={() => folderRef.current?.click()}>
                      폴더 선택
                    </Button>
                  ) : null}
                  <Button variant="ghost" icon="file" onClick={() => filesRef.current?.click()} className={folder ? '' : 'sm:col-span-2'}>
                    개별 파일 선택
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="primary" icon="archive" onClick={() => archiveRef.current?.click()} className="sm:col-span-2">
                    bugreport 선택 (.zip)
                  </Button>
                  <Button variant="ghost" icon="file" onClick={() => filesRef.current?.click()} className="sm:col-span-2">
                    텍스트 로그 선택 (.txt · .log)
                  </Button>
                </>
              )}
            </div>
            {unsupported ? (
              <p className="mt-4 flex max-w-[26rem] items-start gap-2 text-left text-[12px] leading-[1.5] text-warning-ink">
                <Icon name="alert" className="mt-px size-4 shrink-0" />
                {unsupported}
              </p>
            ) : null}
          </div>

          <input
            ref={archiveRef}
            type="file"
            accept={platform === 'iphone' ? archiveAccept() : galaxyAccept()}
            hidden
            onChange={(e) => fromInput(e.currentTarget)}
            data-testid="archive-input"
          />
          <input ref={folderRef} type="file" hidden multiple {...{ webkitdirectory: '' }} onChange={(e) => fromInput(e.currentTarget)} data-testid="folder-input" />
          <input ref={filesRef} type="file" hidden multiple onChange={(e) => fromInput(e.currentTarget)} data-testid="files-input" />

          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Button variant="ghost" icon="flask" onClick={onDemo} className="flex-1" label={undefined}>
              {platform === 'iphone' ? 'iPhone 데모 보기' : 'Galaxy 데모 보기'}
            </Button>
            <Button variant="quiet" icon="help" onClick={onGuide} className="flex-1">
              로그 추출 방법
            </Button>
          </div>
        </div>
        <p className="px-1 text-[11.5px] leading-[1.55] text-muted">
          어느 쪽을 골라도 파일 형식(.tar.gz · .zip · 로그 머리말)으로 기기를 자동 판별합니다. {copy.size}
        </p>
      </section>
    </div>
  );
}
