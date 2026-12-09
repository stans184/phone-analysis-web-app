import type { Theme } from '../../hooks/useTheme';
import { formatBytes, formatNumber, formatStorage } from '../../lib/format';
import { baseName } from '../../parsers/common/paths';
import { SOURCE_KIND_LABEL } from '../../parsers/common/sources';
import type { HardwareReport, SourceFileInfo } from '../../parsers/common/types';
import { EvidenceAccordion } from '../evidence/EvidenceAccordion';
import { Icon, type IconName } from '../common/Icon';
import { Button, ConfidenceTag, SerialText, StatList, type StatRow } from '../common/ui';
import { UnitHeading } from './parts';

const STATUS: Record<SourceFileInfo['status'], { icon: IconName; label: string; className: string }> = {
  parsed: { icon: 'check', label: '분석', className: 'text-good-ink' },
  partial: { icon: 'alert', label: '일부', className: 'text-warning-ink' },
  error: { icon: 'x', label: '오류', className: 'text-critical-ink' },
  ignored: { icon: 'x', label: '제외', className: 'text-muted' },
};

export function InfoDetail({
  report,
  theme,
  onToggleTheme,
  onGuide,
}: {
  report: HardwareReport;
  theme: Theme;
  onToggleTheme: () => void;
  onGuide: () => void;
}) {
  const { device } = report;
  const galaxy = report.platform === 'galaxy';
  const rows: StatRow[] = [];
  if (device.identifier) rows.push({ label: '모델 코드', value: <span className="mono text-[13px]">{device.identifier.value}</span> });
  if (device.hardwareModel) rows.push({ label: galaxy ? '기기 코드명' : '보드 ID', value: <span className="mono text-[13px]">{device.hardwareModel.value}</span> });
  if (device.osVersion) rows.push({ label: galaxy ? 'Android' : 'iOS', value: device.osVersion.value });
  if (device.uiVersion) rows.push({ label: 'One UI', value: device.uiVersion.value });
  if (device.osBuild) rows.push({ label: '빌드', value: <span className="mono text-[12px] break-all">{device.osBuild.value}</span> });
  if (device.securityPatch) rows.push({ label: '보안 패치', value: device.securityPatch.value });
  if (device.capacityBytes) {
    rows.push({
      label: '저장 용량',
      value: (
        <span className="inline-flex items-center gap-1.5">
          {formatStorage(device.capacityBytes.value)} <ConfidenceTag confidence={device.capacityBytes.confidence} />
        </span>
      ),
    });
  }
  if (device.serial) rows.push({ label: '기기 시리얼', value: <SerialText value={device.serial.value} /> });
  const generated = new Date(report.generatedAt);

  return (
    <div className="flex flex-col gap-6">
      {report.demo ? (
        <p className="rounded-xl bg-accent-soft px-3 py-2 text-[12.5px] leading-[1.5] text-ink ring-1 ring-accent/40">
          데모(가상) 데이터입니다. 모델 코드·시리얼·로그 줄은 모두 지어낸 값입니다.
        </p>
      ) : null}

      <section className="flex flex-col gap-3">
        <UnitHeading>기기</UnitHeading>
        <StatList rows={rows} />
        {device.marketingName?.note ? <p className="text-[11.5px] leading-[1.5] text-muted">{device.marketingName.note}</p> : null}
      </section>

      <section className="flex flex-col gap-2" aria-label="분석 경고">
        <UnitHeading>경고 {report.warnings.length ? `${report.warnings.length}건` : '없음'}</UnitHeading>
        {report.warnings.length ? (
          <ul className="flex flex-col gap-1.5" data-testid="warnings">
            {report.warnings.map((w) => (
              <li key={w} className="flex items-start gap-2 text-[12.5px] leading-[1.5] text-ink-2">
                <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-warning-ink" />
                {w}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] text-muted">필요한 로그를 모두 찾았습니다.</p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <UnitHeading>분석한 파일</UnitHeading>
        {report.sources.length ? (
          <ul className="-mx-1 divide-y divide-line">
            {report.sources.map((s) => {
              const st = STATUS[s.status];
              return (
                <li key={s.path} className="flex items-start gap-2.5 px-1 py-2" title={s.message ? `${s.path}\n${s.message}` : s.path}>
                  <span className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold ${st.className}`}>
                    <Icon name={st.icon} className="size-3.5" />
                    <span className="sr-only">{st.label}</span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="mono truncate text-[11.5px] text-ink">{baseName(s.path)}</p>
                    <p className="text-[11px] text-muted">
                      {SOURCE_KIND_LABEL[s.kind]} · {formatBytes(s.size)} · 값 {formatNumber(s.hits)}개
                      {s.status !== 'parsed' ? ` · ${st.label}` : ''}
                      {s.message ? ` — ${s.message}` : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[13px] text-muted">분석한 파일이 없습니다.</p>
        )}
        <EvidenceAccordion
          groups={[
            { label: '모델 코드', evidence: device.identifier?.evidence },
            { label: 'OS', evidence: [...(device.osVersion?.evidence ?? []), ...(device.uiVersion?.evidence ?? [])] },
            { label: '빌드', evidence: device.osBuild?.evidence },
            { label: '기기 시리얼', evidence: device.serial?.evidence },
          ]}
        />
      </section>

      <div className="flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-[12px] leading-[1.5] text-ink-2 ring-1 ring-line">
        <Icon name="shield" className="mt-px size-4 shrink-0 text-good-ink" />
        <p>
          파일은 이 브라우저 안에서만 읽었고 어디에도 보내지 않았습니다. 하드웨어와 무관한 줄은 읽는 즉시 버렸고, 결과는 이 화면(메모리)에만 있습니다. 분석 시각{' '}
          <time dateTime={report.generatedAt}>{generated.toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}</time>
          <span className="mono mt-1 block truncate text-[10.5px] text-muted" title={report.inputLabel}>
            {report.inputLabel}
          </span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="ghost" icon={theme === 'dark' ? 'sun' : 'moon'} onClick={onToggleTheme}>
          {theme === 'dark' ? '라이트 모드' : '다크 모드'}
        </Button>
        <Button variant="ghost" icon="help" onClick={onGuide}>
          로그 추출 방법
        </Button>
      </div>
    </div>
  );
}
