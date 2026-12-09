import type { CameraModule, HardwareReport } from '../../parsers/common/types';
import { EvidenceAccordion } from '../evidence/EvidenceAccordion';
import { Icon } from '../common/Icon';
import { useMask } from '../common/mask';
import { CodeChip, ConfidenceTag, EmptyNote, SerialText } from '../common/ui';
import { VendorLogo } from '../VendorLogo';
import { UnitHeading } from './parts';

function ModuleItem({ c }: { c: CameraModule }) {
  const mask = useMask();
  const v = c.vendor?.value;
  return (
    <li data-testid="camera-module" className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-surface-2 p-3 ring-1 ring-line">
      <p className="flex items-center gap-1.5 text-[13px] font-bold">
        <Icon name="lens" className="size-4 text-ink-2" />
        {c.roleLabel}
      </p>
      {c.megapixels ? (
        <p className="flex items-baseline gap-2" title={c.megapixels.note ? mask.text(c.megapixels.note) : undefined}>
          <span className="text-[22px] leading-none font-bold tracking-tight">{c.megapixels.value}</span>
          <span className="text-[12px] font-semibold text-ink-2">MP</span>
          <ConfidenceTag confidence={c.megapixels.confidence} />
        </p>
      ) : null}
      {c.serial ? <SerialText value={c.serial.value} highlight={3} /> : null}
      {v ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <VendorLogo vendorId={v.vendorId} label={v.label} size="sm" />
          <span className="text-[12px] text-ink-2">{v.vendorId ? v.label : '미확인'}</span>
          {v.code ? <CodeChip>{v.code}</CodeChip> : null}
          {v.vendorId && c.vendor ? <ConfidenceTag confidence={c.vendor.confidence} /> : null}
        </div>
      ) : null}
      <p className="mono text-[10px] text-muted">{c.key}</p>
    </li>
  );
}

export function CameraDetail({ report }: { report: HardwareReport }) {
  const { cameras, cameraSensors, cameraCount } = report;
  const back = cameras.filter((c) => c.role.startsWith('back'));
  const front = cameras.filter((c) => c.role.startsWith('front'));
  const others = cameras.filter((c) => !c.role.startsWith('back') && !c.role.startsWith('front'));
  const identified = cameras.filter((c) => c.vendor?.value.vendorId).length;
  const galaxy = report.platform === 'galaxy';
  const groups = [
    { label: '후면', items: back },
    { label: '전면', items: front },
    { label: '기타', items: others },
  ].filter((g) => g.items.length);

  return (
    <div className="flex flex-col gap-5">
      {cameras.length ? (
        <p className="text-[14px] font-semibold">
          후면 {back.length} · 전면 {front.length}
          {cameraCount ? (
            <span className="ml-2 text-[12px] font-normal text-muted">
              (카메라 서비스가 보고한 ID {cameraCount.value}개 중 논리·중복 ID 를 뺀 물리 카메라)
            </span>
          ) : null}
        </p>
      ) : null}

      {groups.length ? (
        groups.map((g) => (
          <section key={g.label} className="flex flex-col gap-2.5">
            {groups.length > 1 ? <UnitHeading>{g.label}</UnitHeading> : null}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
              {g.items.map((c) => (
                <ModuleItem key={`${c.role}-${c.key}`} c={c} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <EmptyNote>
          {galaxy
            ? cameraCount
              ? `카메라 ${cameraCount.value}개가 보고됐지만 화소·방향 정보(dumpsys media.camera)를 찾지 못했습니다.`
              : '카메라 정보(dumpsys media.camera)를 찾지 못했습니다.'
            : '카메라 모듈 시리얼 키를 찾지 못했습니다 (IOService.txt 필요).'}
        </EmptyNote>
      )}

      {!galaxy && cameras.length ? (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-[11.5px] leading-[1.55] text-ink-2 ring-1 ring-line" data-testid="camera-ios-note">
          iOS 로그는 내부 이미지 센서(Sony 등)가 아닌 모듈 조립사 시리얼만 기록합니다. 표시한 제조사는 카메라 모듈을 조립한 회사이며, 시리얼 앞 3자리 코드표(명세 제공)에 따른 추정입니다.
        </p>
      ) : null}

      {galaxy && cameras.length ? (
        <p className="text-[11.5px] leading-[1.55] text-muted">
          화소 수는 센서 최대 해상도(픽셀 배열)로 계산했습니다. 고화소 센서는 평소 4개·16개 화소를 묶어(비닝) 12MP 등으로 찍으므로 사진 해상도와 다를 수 있습니다.
        </p>
      ) : null}
      {!galaxy && cameras.length && identified === 0 ? (
        <p className="text-[12px] leading-[1.5] text-muted">
          카메라 모듈 시리얼의 앞 코드와 제조사(소니·LG이노텍 등)를 잇는 대응표는 공개 검증된 자료가 없어, 추측하지 않고
          <b className="font-semibold text-ink-2"> 미확인</b>으로 표시합니다.
        </p>
      ) : null}

      {cameraSensors.length ? (
        <section className="flex flex-col gap-2.5 border-t border-line pt-4" data-testid="camera-sensors">
          <UnitHeading>이미지 센서 (로그에 나온 이름)</UnitHeading>
          <ul className="divide-y divide-line">
            {cameraSensors.map((s) => (
              <li key={s.name.value} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className="mono w-[6.5rem] text-[12.5px] font-semibold">{s.name.value}</span>
                <VendorLogo vendorId={s.vendor.value.vendorId} label={s.vendor.value.label} size="sm" />
                <span className="text-[12px] text-ink-2">{s.vendor.value.label}</span>
                {s.position ? <span className="text-[11px] text-muted">{s.position === 'back' ? '후면 추정' : '전면 추정'}</span> : null}
                <ConfidenceTag confidence={s.vendor.confidence} />
              </li>
            ))}
          </ul>
          <p className="text-[11.5px] leading-[1.55] text-muted">
            센서 이름 앞부분(S5K = 삼성 ISOCELL, IMX = 소니, OV = 옴니비전, HI = SK하이닉스)으로 제조사를 추정했습니다. 어느 센서가 어느 카메라에 쓰였는지는 로그만으로
            확정할 수 없습니다.
          </p>
        </section>
      ) : null}

      <EvidenceAccordion
        groups={[
          ...cameras.map((c) => ({
            label: `${c.roleLabel} — ${c.key}`,
            note: c.megapixels?.note ?? c.vendor?.note,
            evidence: [...(c.megapixels?.evidence ?? []), ...(c.serial?.evidence ?? [])],
            alternates: c.serial?.alternates,
          })),
          ...cameraSensors.map((s) => ({ label: `센서 ${s.name.value}`, note: s.vendor.note, evidence: s.name.evidence })),
          { label: '카메라 개수', evidence: cameraCount?.evidence },
        ]}
      />
    </div>
  );
}
