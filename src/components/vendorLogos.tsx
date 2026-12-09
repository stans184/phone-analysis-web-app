/**
 * 제조사 워드마크 (로컬 인라인 SVG).
 * 공식 로고 벡터를 복제하지 않고, 번들 폰트로 쓴 단순화된 워드마크 + 브랜드 대표색(근사값)으로 만든다.
 * 색은 index.css 의 .vendor-* 클래스가 CSS 변수(--brand)로 지정해 다크/라이트에 맞춰 바뀐다.
 * textLength 로 글자 폭을 고정해 폰트가 늦게 로드되거나 대체돼도 크기가 흔들리지 않는다.
 */
import type { ReactNode } from 'react';
import type { VendorId } from '../data/vendors';

export interface LogoDefinition {
  /** viewBox 너비 (높이는 32 고정) */
  width: number;
  className: string;
  render: () => ReactNode;
}

const SANS = 'var(--font-sans)';
const SERIF = "Georgia, 'Times New Roman', 'Nanum Myeongjo', serif";
const BASE = 23.5;

const word = (
  text: string,
  opts: { x?: number; length: number; weight?: number; fill?: string; size?: number; spacing?: number; family?: string },
) => (
  <text
    x={opts.x ?? 0}
    y={BASE}
    textLength={opts.length}
    lengthAdjust="spacingAndGlyphs"
    fontFamily={opts.family ?? SANS}
    fontWeight={opts.weight ?? 700}
    fontSize={opts.size ?? 22}
    letterSpacing={opts.spacing ?? 0}
    fill={opts.fill ?? 'currentColor'}
  >
    {text}
  </text>
);

export const VENDOR_LOGOS: Record<VendorId, LogoDefinition> = {
  apple: {
    width: 66,
    className: 'vendor-apple',
    render: () => word('Apple', { length: 64, weight: 600 }),
  },
  samsung: {
    width: 132,
    className: 'vendor-samsung',
    render: () => word('SAMSUNG', { length: 130, weight: 800, fill: 'var(--brand)', size: 21 }),
  },
  'lg-display': {
    width: 128,
    className: 'vendor-lg',
    render: () => (
      <>
        <circle cx="13" cy="16" r="12" fill="var(--brand)" />
        {word('LG', { x: 4.5, length: 17, weight: 800, fill: '#fff', size: 14 })}
        {word('Display', { x: 31, length: 96, weight: 600 })}
      </>
    ),
  },
  'lg-innotek': {
    width: 130,
    className: 'vendor-lg',
    render: () => (
      <>
        <circle cx="13" cy="16" r="12" fill="var(--brand)" />
        {word('LG', { x: 4.5, length: 17, weight: 800, fill: '#fff', size: 14 })}
        {word('Innotek', { x: 31, length: 98, weight: 600 })}
      </>
    ),
  },
  boe: {
    width: 76,
    className: 'vendor-boe',
    render: () => (
      <>
        {word('BOE', { length: 62, weight: 800, fill: 'var(--brand)', size: 23 })}
        <rect x="66" y="6" width="9" height="9" rx="2" fill="var(--brand)" />
      </>
    ),
  },
  'sk-hynix': {
    width: 118,
    className: 'vendor-sk',
    render: () => (
      <g>
        {word('SK', { length: 32, weight: 800, fill: 'var(--brand)' })}
        <g className="vendor-sk2">{word('hynix', { x: 38, length: 78, weight: 600, fill: 'var(--brand)' })}</g>
      </g>
    ),
  },
  micron: {
    width: 102,
    className: 'vendor-micron',
    render: () => (
      <>
        <path d="M2 26 10 7l8 19" fill="none" stroke="var(--brand)" strokeWidth="3.2" strokeLinejoin="round" />
        {word('Micron', { x: 22, length: 79, weight: 700, fill: 'var(--brand)' })}
      </>
    ),
  },
  kioxia: {
    width: 116,
    className: 'vendor-kioxia',
    render: () => word('KIOXIA', { length: 114, weight: 700, size: 21, spacing: 2 }),
  },
  'sandisk-wd': {
    width: 118,
    className: 'vendor-sandisk',
    render: () => (
      <>
        {word('SanDisk', { length: 100, weight: 800, fill: 'var(--brand)' })}
        {word('WD', { x: 104, length: 13, weight: 700, size: 9 })}
      </>
    ),
  },
  sony: {
    width: 94,
    className: 'vendor-sony',
    render: () => word('SONY', { length: 92, weight: 700, family: SERIF, size: 23, spacing: 3 }),
  },
  sharp: {
    width: 100,
    className: 'vendor-sharp',
    render: () => word('SHARP', { length: 98, weight: 800, fill: 'var(--brand)', size: 22 }),
  },
  desay: {
    width: 104,
    className: 'vendor-desay',
    render: () => (
      <>
        <rect x="0" y="7" width="5" height="18" rx="1.5" fill="var(--brand)" />
        {word('DESAY', { x: 10, length: 93, weight: 700 })}
      </>
    ),
  },
  sunwoda: {
    width: 122,
    className: 'vendor-sunwoda',
    render: () => (
      <>
        <circle cx="9" cy="16" r="8" fill="var(--brand)" />
        {word('Sunwoda', { x: 22, length: 99, weight: 700 })}
      </>
    ),
  },
  simplo: {
    width: 110,
    className: 'vendor-simplo',
    render: () => (
      <>
        <path d="M1 25 9 7h8l-8 18z" fill="var(--brand)" />
        {word('SIMPLO', { x: 20, length: 89, weight: 700 })}
      </>
    ),
  },
  atl: {
    width: 64,
    className: 'vendor-atl',
    render: () => (
      <>
        {word('ATL', { length: 50, weight: 800, fill: 'var(--brand)', size: 23 })}
        <rect x="54" y="19" width="9" height="5" rx="1.5" fill="var(--brand)" />
      </>
    ),
  },
  qualcomm: {
    width: 142,
    className: 'vendor-qualcomm',
    render: () => (
      <>
        <path d="M10 4.5c3.2 4 6.5 7.3 6.5 12.2A6.5 6.5 0 0 1 3.5 16.7c0-2.9 1.5-5 3.4-6.9.2 2 .9 3.3 2.2 4.1-.6-3.3-.1-6.3.9-9.4z" fill="var(--brand)" />
        {word('Snapdragon', { x: 22, length: 119, weight: 700 })}
      </>
    ),
  },
  exynos: {
    width: 116,
    className: 'vendor-exynos',
    render: () => (
      <>
        {word('EXYNOS', { length: 104, weight: 800, fill: 'var(--brand)', size: 21, spacing: 1 })}
        <rect x="107" y="20" width="8" height="4" rx="1.2" fill="var(--brand)" />
      </>
    ),
  },
  mediatek: {
    width: 126,
    className: 'vendor-mediatek',
    render: () => (
      <>
        <path d="M1 25V7h4.2l3.3 7 3.3-7H16v18h-3.6V14.8l-3.9 7.4-3.9-7.4V25z" fill="var(--brand)" />
        {word('MediaTek', { x: 21, length: 104, weight: 700 })}
      </>
    ),
  },
  omnivision: {
    width: 136,
    className: 'vendor-omnivision',
    render: () => (
      <>
        <circle cx="10" cy="16" r="8.5" fill="none" stroke="var(--brand)" strokeWidth="3" />
        <circle cx="10" cy="16" r="2.6" fill="var(--brand)" />
        {word('OmniVision', { x: 23, length: 112, weight: 700 })}
      </>
    ),
  },
  broadcom: {
    width: 150,
    className: 'vendor-broadcom',
    render: () => (
      <>
        <circle cx="13" cy="16" r="12" fill="var(--brand)" />
        <path d="M5 18.5c2.4 0 3.3-6.5 5.6-6.5s2.1 6.5 4.8 6.5 2.6-6.5 5.6-6.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        {word('BROADCOM', { x: 31, length: 118, weight: 700, size: 20 })}
      </>
    ),
  },
  cowell: {
    width: 104,
    className: 'vendor-cowell',
    render: () => (
      <>
        <path d="M14 8.5a8 8 0 1 0 0 15" fill="none" stroke="var(--brand)" strokeWidth="3.4" strokeLinecap="round" />
        {word('Cowell', { x: 20, length: 83, weight: 700 })}
      </>
    ),
  },
  foxconn: {
    width: 128,
    className: 'vendor-foxconn',
    render: () => word('FOXCONN', { length: 126, weight: 800, fill: 'var(--brand)', size: 21, spacing: 1 }),
  },
  nxp: {
    width: 70,
    className: 'vendor-nxp',
    render: () => (
      <>
        {word('NXP', { length: 58, weight: 800, fill: 'var(--brand)', size: 24 })}
        <rect x="61" y="7" width="8" height="8" rx="1.5" fill="var(--brand)" />
      </>
    ),
  },
  cirrus: {
    width: 136,
    className: 'vendor-cirrus',
    render: () => (
      <>
        <path d="M3 22c3-9 9-13 17-12-5 1-9 5-11 12z" fill="var(--brand)" />
        {word('CIRRUS LOGIC', { x: 24, length: 111, weight: 700, size: 17 })}
      </>
    ),
  },
  tsmc: {
    width: 76,
    className: 'vendor-tsmc',
    render: () => word('tsmc', { length: 74, weight: 800, fill: 'var(--brand)', size: 25 }),
  },
};
