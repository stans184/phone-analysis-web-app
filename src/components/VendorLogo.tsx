import { VENDORS, type VendorId } from '../data/vendors';
import { VENDOR_LOGOS } from './vendorLogos';

const HEIGHT = { sm: 16, md: 22, lg: 30 } as const;

export interface VendorLogoProps {
  vendorId: VendorId | null;
  /** 매핑되지 않은 경우 모노그램에 쓸 이름 (예: 'Dynapack' 또는 '미확인') */
  label?: string;
  /** 원문 코드 (시리얼 접두사 등) — 미확인일 때 함께 표시 */
  code?: string | null;
  size?: keyof typeof HEIGHT;
  className?: string;
}

function initials(label: string | undefined): string {
  if (!label || label === '미확인') return '?';
  const letters = label.replace(/[^A-Za-z0-9가-힣]/g, '');
  return letters.slice(0, 2).toUpperCase() || '?';
}

/** 제조사 로고. 지원 목록에 없으면 모노그램 배지 + 원문 코드로 폴백한다. */
export function VendorLogo({ vendorId, label, code, size = 'md', className = '' }: VendorLogoProps) {
  const height = HEIGHT[size];
  const def = vendorId ? VENDOR_LOGOS[vendorId] : null;

  if (vendorId && def) {
    return (
      <svg
        role="img"
        aria-label={VENDORS[vendorId].name}
        viewBox={`0 0 ${def.width} 32`}
        height={height}
        width={(def.width / 32) * height}
        className={`vendor-logo ${def.className} shrink-0 text-ink ${className}`}
        data-vendor={vendorId}
      >
        {def.render()}
      </svg>
    );
  }

  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`} data-vendor="unknown">
      <svg
        role="img"
        aria-label={label && label !== '미확인' ? `${label} (로고 없음)` : '제조사 미확인'}
        viewBox="0 0 32 32"
        height={height}
        width={height}
        className="shrink-0 text-muted"
      >
        <rect x="1.5" y="1.5" width="29" height="29" rx="8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 2.5" />
        <text x="16" y="21" textAnchor="middle" fontFamily="var(--font-mono)" fontWeight="700" fontSize="12" fill="currentColor">
          {initials(label)}
        </text>
      </svg>
      {code ? <span className="mono truncate text-xs text-ink-2">{code}</span> : null}
    </span>
  );
}
