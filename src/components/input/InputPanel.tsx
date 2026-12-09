import { useRef, useState, type DragEvent } from 'react';
import { inputFilesFromDrop, inputFilesFromList, requestFromFiles, type AnalysisRequest } from '../../lib/fileInputs';
import { archiveAccept, supportsDirectoryInput, supportsGzipStream } from '../../lib/platform';
import { Icon } from '../common/Icon';
import { Button } from '../common/ui';
import type { InputFile } from '../../worker/pipeline';
import { PartsSchematic } from './PartsSchematic';

export function InputPanel({
  onRequest,
  onEmpty,
  onDemo,
  onGuide,
}: {
  onRequest: (request: AnalysisRequest) => void;
  onEmpty: (scanned: number) => void;
  onDemo: () => void;
  onGuide: () => void;
}) {
  const archiveRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const depth = useRef(0);
  const gzip = supportsGzipStream();
  const folder = supportsDirectoryInput();

  const submit = (files: InputFile[]) => {
    const req = requestFromFiles(files);
    if (req.kind === 'empty') onEmpty(req.scanned);
    else onRequest(req);
  };

  const fromInput = (input: HTMLInputElement | null) => {
    if (!input?.files?.length) return;
    submit(inputFilesFromList(input.files));
    input.value = '';
  };

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    setBusy(true);
    try {
      const { files, scanned } = await inputFilesFromDrop(e.dataTransfer);
      if (!files.length) onEmpty(scanned);
      else submit(files);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid items-center gap-8 py-6 lg:grid-cols-[1.05fr_1fr] lg:gap-12 lg:py-14">
      <section className="rise-in">
        <p className="mono text-[10.5px] tracking-[0.22em] text-muted uppercase">sysdiagnose · Analytics · on-device</p>
        <h1 className="mt-3 text-[40px] leading-[0.98] font-extrabold tracking-[-0.045em] text-balance sm:text-[56px]">
          아이폰 속 부품,
          <br />
          <span className="text-accent">로그</span>로 확인한다.
        </h1>
        <p className="mt-5 max-w-[34rem] text-[15.5px] leading-[1.65] text-ink-2">
          진단 로그에서 디스플레이·배터리·DRAM·NAND·카메라의 제조사와 배터리 상태를 읽어 냅니다. 파일은 이 브라우저 안에서만
          열리고, 어떤 서버로도 전송되지 않습니다.
        </p>
        <ul className="mt-6 grid max-w-[34rem] gap-2.5 text-[13.5px] sm:grid-cols-3">
          {[
            ['shield', '전송 없음', '네트워크 요청 0건'],
            ['plane', '오프라인', '설치 후 비행기 모드 OK'],
            ['eyeOff', '시리얼 가림', '기본값으로 마스킹'],
          ].map(([icon, title, sub]) => (
            <li key={title} className="flex items-start gap-2.5 rounded-xl bg-surface/70 p-3 ring-1 ring-line">
              <Icon name={icon as 'shield'} className="mt-0.5 size-[18px] shrink-0 text-accent" />
              <span>
                <b className="block font-bold">{title}</b>
                <span className="text-[12px] text-muted">{sub}</span>
              </span>
            </li>
          ))}
        </ul>
        <PartsSchematic className="mt-8 hidden h-[260px] w-auto max-w-full lg:block" />
      </section>

      <section
        className="rise-in [animation-delay:90ms]"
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
        <div
          data-testid="dropzone"
          className={`part-card relative overflow-hidden p-5 transition-[background-color,box-shadow] duration-150 sm:p-7 ${
            dragging ? 'bg-accent-soft shadow-[0_0_0_2px_var(--accent)]' : ''
          }`}
        >
          <div
            className={`flex flex-col items-center rounded-2xl border-[1.5px] border-dashed px-4 py-9 text-center transition-colors ${
              dragging ? 'border-accent' : 'border-line-strong'
            }`}
          >
            <span className="grid size-14 place-items-center rounded-2xl bg-ink text-bg">
              <Icon name="upload" className="size-6" />
            </span>
            <p className="mt-4 text-[17px] font-bold tracking-tight">
              {busy ? '폴더를 훑는 중…' : dragging ? '여기에 놓으세요' : 'sysdiagnose 파일을 끌어다 놓기'}
            </p>
            <p className="mt-1.5 max-w-[26rem] text-[13px] leading-[1.55] text-muted">
              <span className="mono text-[12px] text-ink-2">sysdiagnose_….tar.gz</span> 압축 파일, 압축을 푼 폴더, 또는
              IODeviceTree.txt · IOService.txt · Analytics-*.ips.ca.synced 파일
            </p>

            <div className="mt-6 grid w-full max-w-[26rem] gap-2 sm:grid-cols-2">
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
            </div>
            {!gzip ? (
              <p className="mt-4 flex max-w-[26rem] items-start gap-2 text-left text-[12px] leading-[1.5] text-warning-ink">
                <Icon name="alert" className="mt-px size-4 shrink-0" />
                이 브라우저는 .tar.gz 스트리밍 해제를 지원하지 않습니다(iOS 16.4 이상 필요). 압축을 푼 폴더나 개별 파일은 분석할 수
                있습니다.
              </p>
            ) : null}
          </div>

          <input ref={archiveRef} type="file" accept={archiveAccept()} hidden onChange={(e) => fromInput(e.currentTarget)} data-testid="archive-input" />
          <input
            ref={folderRef}
            type="file"
            hidden
            multiple
            {...{ webkitdirectory: '' }}
            onChange={(e) => fromInput(e.currentTarget)}
            data-testid="folder-input"
          />
          <input ref={filesRef} type="file" hidden multiple onChange={(e) => fromInput(e.currentTarget)} data-testid="files-input" />

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Button variant="ghost" icon="flask" onClick={onDemo} className="flex-1">
              데모로 둘러보기
            </Button>
            <Button variant="quiet" icon="help" onClick={onGuide} className="flex-1">
              로그 추출 방법
            </Button>
          </div>
        </div>
        <p className="mt-3 px-1 text-[12px] leading-[1.55] text-muted">
          200–600MB 아카이브도 필요한 파일만 골라 읽으면서 바로 버리므로 아이폰 Safari 에서도 분석할 수 있습니다.
        </p>
      </section>
    </div>
  );
}
