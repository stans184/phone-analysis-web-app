import { formatNumber } from '../../lib/format';
import type { BatteryUnit } from '../../parsers/common/types';

interface Row {
  key: string;
  label: string;
  value: number;
  emphasis?: boolean;
}

/**
 * 배터리 용량 비교 (mAh). 표 자체가 데이터 보기이고 막대는 보조 표시다.
 * 한 가지 색: 건강도 계산에 쓰는 Nominal 만 강조색, 나머지는 회색.
 * 막대는 왼쪽 기준선에 붙이고 값 쪽 끝만 둥글린다. 설계 용량 위치에 기준선을 긋는다.
 */
export function CapacityBars({ battery }: { battery: BatteryUnit }) {
  const rows: Row[] = [];
  if (battery.designCapacity) rows.push({ key: 'design', label: '설계 용량', value: battery.designCapacity.value });
  if (battery.nominalChargeCapacity) {
    rows.push({ key: 'nominal', label: '현재 최대 충전', value: battery.nominalChargeCapacity.value, emphasis: true });
  }
  if (battery.maximumFcc) rows.push({ key: 'fcc', label: 'MaximumFCC', value: battery.maximumFcc.value });
  if (battery.rawMaxCapacity) rows.push({ key: 'raw', label: 'AppleRawMax', value: battery.rawMaxCapacity.value });
  if (rows.length < 2) return null;

  const design = battery.designCapacity?.value;
  const max = Math.max(...rows.map((r) => r.value));

  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex items-baseline justify-between text-[11.5px] text-muted">
        <span>용량 비교</span>
        <span className="mono text-[10px]">mAh</span>
      </figcaption>
      <table className="w-full table-fixed border-separate border-spacing-y-1.5 text-[12px]">
        <colgroup>
          <col className="w-[6.9rem]" />
          <col />
          <col className="w-[3.4rem]" />
          <col className="w-[3.4rem]" />
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th scope="col">항목</th>
            <th scope="col">막대</th>
            <th scope="col">mAh</th>
            <th scope="col">설계 대비</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const ratio = design ? (r.value / design) * 100 : null;
            return (
              <tr key={r.key} title={ratio !== null ? `${r.label} ${formatNumber(r.value)}mAh · 설계 대비 ${ratio.toFixed(1)}%` : undefined}>
                <th scope="row" className={`truncate pr-3 text-left font-normal whitespace-nowrap ${r.emphasis ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                  {r.label}
                </th>
                <td className="relative py-1">
                  <div className="relative h-2">
                    <div
                      data-testid="capacity-bar"
                      className={`absolute inset-y-0 left-0 rounded-r-[4px] ${r.emphasis ? 'bg-accent' : 'bg-muted/45'}`}
                      style={{ width: `${(r.value / max) * 100}%` }}
                    />
                    {design ? (
                      <div
                        className="absolute -top-1 -bottom-1 w-px bg-ink/50"
                        style={{ left: `${(design / max) * 100}%` }}
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                </td>
                <td className={`pl-3 text-right whitespace-nowrap tabular-nums ${r.emphasis ? 'font-semibold text-ink' : 'text-ink-2'}`}>
                  {formatNumber(r.value)}
                </td>
                <td className="mono pl-2 text-right text-[10.5px] whitespace-nowrap text-muted">
                  {ratio !== null && r.key !== 'design' ? `${ratio.toFixed(1)}%` : ''}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </figure>
  );
}
