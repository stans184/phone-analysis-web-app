import { formatPercent } from '../../lib/format';
import { HEALTH_THRESHOLD } from '../../lib/tiles';

/**
 * 배터리 건강도 미터 (한 비율 vs 기준선). 트랙은 채움과 같은 색의 옅은 단계,
 * 80% 기준선은 표면색 테두리로 채움과 분리한다. 계산식은 미터 아래에 항상 글자로 보여 주므로
 * 호버 툴팁을 따로 두지 않는다 (터치 기기에서 호버가 남는 문제도 피함).
 */
export function HealthMeter({ percent }: { percent: number }) {
  const good = percent >= HEALTH_THRESHOLD;
  const fill = Math.max(0, Math.min(100, percent));
  const label = formatPercent(percent) ?? '';

  return (
    <div className="pt-4">
      <div
        role="meter"
        aria-label="배터리 건강도"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent * 10) / 10}
        aria-valuetext={`${label}, 기준 ${HEALTH_THRESHOLD}% ${good ? '이상' : '미만'}`}
        className={`relative h-3 rounded-full ${good ? 'bg-[var(--good-track)]' : 'bg-[var(--warning-track)]'}`}
      >
        <div
          className={`absolute inset-y-0 left-0 rounded-full ${good ? 'bg-good' : 'bg-warning'} transition-[width] duration-700 ease-out`}
          style={{ width: `${fill}%` }}
        />
        <div
          className="absolute -top-1.5 -bottom-1.5 w-[3px] -translate-x-1/2 rounded-full bg-ink shadow-[0_0_0_2px_var(--surface)]"
          style={{ left: `${HEALTH_THRESHOLD}%` }}
          aria-hidden="true"
        />
      </div>
      <div className="mono relative mt-2 h-4 text-[10px] text-muted" aria-hidden="true">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2 text-ink-2" style={{ left: `${HEALTH_THRESHOLD}%` }}>
          {HEALTH_THRESHOLD}% 기준
        </span>
        <span className="absolute right-0">100</span>
      </div>
    </div>
  );
}
