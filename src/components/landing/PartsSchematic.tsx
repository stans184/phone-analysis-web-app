/**
 * 입력 화면의 분해도: 스마트폰 윤곽 위에 이 도구가 읽는 부품 위치를 지시선으로 표시한다.
 * 장식용이라 스크린리더에서는 숨긴다.
 */
const LABELS = [
  { id: 'P-01', name: '디스플레이', x: 176, y: 56, lx: 236, ly: 40 },
  { id: 'P-02', name: '배터리', x: 161, y: 210, lx: 236, ly: 200 },
  { id: 'P-03', name: 'RAM·ROM', x: 96, y: 143, lx: 4, ly: 150 },
  { id: 'P-04', name: '카메라', x: 91, y: 47, lx: 4, ly: 34 },
  { id: 'P-05', name: 'AP·통신', x: 96, y: 113, lx: 4, ly: 96 },
  { id: 'P-06', name: '진단', x: 118, y: 164, lx: 236, ly: 120 },
] as const;

export function PartsSchematic({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 300" className={className} aria-hidden="true" fill="none">
      {/* 본체 */}
      <rect x="62" y="16" width="148" height="272" rx="30" stroke="var(--line-strong)" strokeWidth="1.5" />
      <rect x="70" y="24" width="132" height="256" rx="23" stroke="var(--line)" strokeWidth="1" strokeDasharray="3 3" />
      {/* 카메라 범프 */}
      <rect x="74" y="30" width="58" height="58" rx="16" stroke="var(--ink-2)" strokeWidth="1.4" />
      <circle cx="91" cy="47" r="10" stroke="var(--ink-2)" strokeWidth="1.4" />
      <circle cx="91" cy="72" r="10" stroke="var(--ink-2)" strokeWidth="1.4" />
      <circle cx="115" cy="59" r="10" stroke="var(--ink-2)" strokeWidth="1.4" />
      {/* 로직보드 */}
      <rect x="76" y="96" width="44" height="74" rx="6" stroke="var(--ink-2)" strokeWidth="1.3" />
      <rect x="84" y="104" width="24" height="18" rx="2.5" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
      <rect x="84" y="132" width="24" height="22" rx="2.5" stroke="var(--ink-2)" strokeWidth="1.2" />
      {/* 배터리 */}
      <rect x="128" y="102" width="66" height="160" rx="10" stroke="var(--ink-2)" strokeWidth="1.4" />
      <path d="M150 168h22M161 157v22" stroke="var(--line-strong)" strokeWidth="1.4" strokeLinecap="round" />
      {/* 지시선 */}
      {LABELS.map((l) => {
        const right = l.lx > 160;
        const anchorX = right ? l.lx - 6 : l.lx + 60;
        return (
          <g key={l.id}>
            <path d={`M${l.x} ${l.y} L${anchorX} ${l.ly + 6}`} stroke="var(--accent)" strokeWidth="1" />
            <circle cx={l.x} cy={l.y} r="3" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
            <text x={right ? l.lx : l.lx} y={l.ly} fontFamily="var(--font-mono)" fontSize="8" letterSpacing="1.2" fill="var(--muted)">
              {l.id}
            </text>
            <text x={l.lx} y={l.ly + 13} fontFamily="var(--font-sans)" fontSize="11.5" fontWeight="700" fill="var(--ink)">
              {l.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
