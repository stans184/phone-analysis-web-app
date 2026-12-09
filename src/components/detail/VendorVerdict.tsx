import { VENDORS } from '../../data/vendors';
import type { Field, VendorMatch } from '../../parsers/common/types';
import { CodeChip, ConfidenceTag, EmptyNote } from '../common/ui';
import { useMask } from '../common/mask';
import { VendorLogo } from '../VendorLogo';

const BASIS_LABEL: Record<VendorMatch['basis'], string> = {
  prefix: '접두 코드',
  name: '로그 표기',
  jedec: 'JEDEC ID',
  pnp: 'EDID 제조사 ID',
  part: '부품 번호',
  none: '코드',
};

/** 제조사 판정 블록: 로고 · 이름 · 신뢰도 · 근거 코드 */
export function VendorVerdict({ field, role, empty }: { field?: Field<VendorMatch>; role: string; empty: string }) {
  const mask = useMask();
  if (!field) return <EmptyNote>{empty}</EmptyNote>;
  const v = field.value;
  const known = v.vendorId !== null;
  const nameKo = v.vendorId ? VENDORS[v.vendorId].nameKo : undefined;

  return (
    <div className="flex flex-col gap-2.5" data-testid={`vendor-${role}`}>
      <div className="flex min-h-[44px] items-center rounded-xl bg-surface-2 px-3.5 py-2 ring-1 ring-line">
        <VendorLogo vendorId={v.vendorId} label={v.label} code={known ? null : v.code} size="lg" />
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span className="text-[15px] font-bold tracking-tight">{known ? v.label : '제조사 미확인'}</span>
        {nameKo ? <span className="text-[12.5px] text-muted">{nameKo}</span> : null}
        <ConfidenceTag confidence={field.confidence} />
        {v.code ? (
          <CodeChip title={v.source}>
            {BASIS_LABEL[v.basis]} {v.code}
          </CodeChip>
        ) : null}
      </div>
      {field.note ? <p className="text-[12px] leading-[1.45] text-muted">{mask.text(field.note)}</p> : null}
      {!field.note && v.source ? <p className="text-[12px] leading-[1.45] text-muted">출처: {v.source}</p> : null}
    </div>
  );
}
