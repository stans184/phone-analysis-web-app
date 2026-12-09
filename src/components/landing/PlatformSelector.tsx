import type { Platform } from '../../parsers/common/types';

/** 브랜드 로고 대신 쓰는 단순한 기기 윤곽 (아이폰: 알약형 카메라 구멍 · 갤럭시: 원형 펀치홀) */
export function DeviceGlyph({ platform, className = '' }: { platform: Platform; className?: string }) {
  return (
    <svg viewBox="0 0 28 40" className={className} aria-hidden="true" fill="none">
      <rect x="2" y="1.5" width="24" height="37" rx={platform === 'iphone' ? 6 : 4.2} stroke="currentColor" strokeWidth="1.8" />
      {platform === 'iphone' ? (
        <rect x="10" y="4.6" width="8" height="2.6" rx="1.3" fill="currentColor" />
      ) : (
        <circle cx="14" cy="5.6" r="1.45" fill="currentColor" />
      )}
      <rect x="5.5" y="10" width="17" height="2" rx="1" fill="var(--accent)" opacity="0.9" />
      <rect x="5.5" y="14.5" width="11" height="1.6" rx=".8" fill="currentColor" opacity=".35" />
    </svg>
  );
}

const OPTIONS: { id: Platform; name: string; os: string; format: string }[] = [
  { id: 'iphone', name: 'iPhone', os: 'iOS', format: '권장 .tar.gz' },
  { id: 'galaxy', name: 'Galaxy', os: 'Android', format: '권장 .zip' },
];

/** 플랫폼 선택 (라디오 카드). 선택은 안내 문구·데모·가이드만 바꾸고, 실제 분석은 파일로 자동 판별한다. */
export function PlatformSelector({ value, onChange }: { value: Platform; onChange: (p: Platform) => void }) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-2 text-[12px] font-semibold text-ink-2">어떤 폰의 로그인가요?</legend>
      <div className="grid grid-cols-2 gap-2" data-testid="platform-selector">
        {OPTIONS.map((o) => {
          const checked = value === o.id;
          return (
            <label
              key={o.id}
              data-testid={`platform-${o.id}`}
              data-checked={checked}
              className={`relative flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 transition-[background-color,box-shadow] duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${
                checked ? 'bg-ink text-bg ring-ink' : 'bg-surface text-ink ring-line-strong hover:bg-surface-2'
              }`}
            >
              <input type="radio" name="platform" value={o.id} checked={checked} onChange={() => onChange(o.id)} className="sr-only" />
              <DeviceGlyph platform={o.id} className="h-9 w-auto shrink-0" />
              <span className="min-w-0 leading-tight">
                <span className="block text-[15px] font-extrabold tracking-tight">
                  {o.name} <span className={`text-[12px] font-semibold ${checked ? 'text-bg/70' : 'text-muted'}`}>({o.os})</span>
                </span>
                <span className={`mono mt-0.5 block truncate text-[10.5px] ${checked ? 'text-bg/75' : 'text-muted'}`}>{o.format}</span>
              </span>
              {checked ? <span className="absolute top-2 right-2.5 size-2 rounded-full bg-accent" aria-hidden="true" /> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
