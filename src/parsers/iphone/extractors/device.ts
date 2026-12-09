import { marketingNameFor, MODEL_IDENTIFIER } from '../../../data/deviceModels';
import type { AnalyticsResult } from '../analytics';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import { ioToIdentifier, ioToStrings, parseIOValue } from '../ioreg/valueParser';
import type { SysctlResult } from '../supplementary/sysctl';
import type { DeviceSection, Field } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';

const HARDWARE_MODEL = /^[A-Z]\d{1,3}[A-Z]?AP$/; // D94AP 등 보드 코드
const PLATFORM_CLASS = /IOPlatformExpertDevice/;

export interface DeviceInputs {
  ioreg: IoregSource[];
  sysctl: SysctlResult | null;
  analytics: AnalyticsResult[];
  archiveName?: string;
}

export function extractDevice({ ioreg, sysctl, analytics, archiveName }: DeviceInputs): DeviceSection {
  const platformFirst = <T>(a: { hit: { className: string | null } }, b: { hit: { className: string | null } }) =>
    Number(PLATFORM_CLASS.test(b.hit.className ?? '')) - Number(PLATFORM_CLASS.test(a.hit.className ?? '')) as unknown as T;

  // 모델 식별자: IODeviceTree model/compatible → IOService → sysctl hw.machine → Analytics 헤더
  const idCandidates: Field<string>[] = [];
  const hwCandidates: Field<string>[] = [];
  const modelHits = hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.modelId)).sort((a, b) => {
    const kind = Number(a.source.kind === 'ioService') - Number(b.source.kind === 'ioService');
    return kind !== 0 ? kind : (platformFirst(a, b) as number);
  });
  for (const { source, hit } of modelHits) {
    for (const s of ioToStrings(parseIOValue(hit.raw))) {
      if (MODEL_IDENTIFIER.test(s)) idCandidates.push(makeField(s, 'confirmed', [hitEvidence(source.file, hit)]));
      else if (HARDWARE_MODEL.test(s)) hwCandidates.push(makeField(s, 'confirmed', [hitEvidence(source.file, hit)]));
    }
  }
  const machine = sysctl?.values['hw.machine'];
  if (machine && MODEL_IDENTIFIER.test(machine.value)) idCandidates.push(makeField(machine.value, 'confirmed', [machine.evidence]));
  const hwModel = sysctl?.values['hw.model'];
  if (hwModel && HARDWARE_MODEL.test(hwModel.value)) hwCandidates.push(makeField(hwModel.value, 'confirmed', [hwModel.evidence]));
  for (const a of analytics) {
    if (a.productType) idCandidates.push(makeField(a.productType.value, 'confirmed', [a.productType.evidence]));
  }
  const identifier = chooseField(idCandidates);

  // 제품명: 로그의 product-name → 식별자 매핑표
  const nameCandidates: Field<string>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.productName))) {
    const s = ioToIdentifier(parseIOValue(hit.raw));
    if (s && /iphone|ipad|ipod/i.test(s)) nameCandidates.push(makeField(s, 'confirmed', [hitEvidence(source.file, hit)]));
  }
  if (identifier) {
    const mapped = marketingNameFor(identifier.value);
    if (mapped) nameCandidates.push(makeField(mapped, 'derived', identifier.evidence, `${identifier.value} → 모델명 매핑표`));
  }
  const marketingName = chooseField(nameCandidates);

  // iOS 버전·빌드: sysctl → Analytics 헤더 → 아카이브 이름
  const versionCandidates: Field<string>[] = [];
  const buildCandidates: Field<string>[] = [];
  const prodVer = sysctl?.values['kern.osproductversion'];
  if (prodVer) versionCandidates.push(makeField(prodVer.value, 'confirmed', [prodVer.evidence]));
  const osBuild = sysctl?.values['kern.osversion'];
  if (osBuild) buildCandidates.push(makeField(osBuild.value, 'confirmed', [osBuild.evidence]));
  const sortedAnalytics = [...analytics].sort((a, b) => b.file.localeCompare(a.file));
  for (const a of sortedAnalytics) {
    if (a.osVersion?.version) versionCandidates.push(makeField(a.osVersion.version, 'confirmed', [a.osVersion.evidence]));
    if (a.osVersion?.build) buildCandidates.push(makeField(a.osVersion.build, 'confirmed', [a.osVersion.evidence]));
  }
  const archiveBuild = archiveName ? /_iPhone-OS_[A-Za-z]+_([0-9]{2}[A-Z][0-9]{1,4}[a-z]?)/.exec(archiveName) : null;
  if (archiveName && archiveBuild) {
    buildCandidates.push(makeField(archiveBuild[1], 'derived', [{ file: archiveName, line: null, text: archiveName, context: '아카이브 파일명' }]));
  }

  // 기기 시리얼 (민감 정보)
  const serialCandidates: Field<string>[] = [];
  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.platformSerial)).sort((a, b) => platformFirst(a, b) as number)) {
    // IODeviceTree 의 serial-number 는 루트 플랫폼 노드 것만 기기 시리얼로 본다.
    if (hit.key === 'serial-number' && !PLATFORM_CLASS.test(hit.className ?? '')) continue;
    const s = ioToIdentifier(parseIOValue(hit.raw));
    if (s) serialCandidates.push(makeField(s, 'confirmed', [hitEvidence(source.file, hit)]));
  }

  return {
    identifier,
    marketingName,
    hardwareModel: chooseField(hwCandidates),
    osVersion: chooseField(versionCandidates),
    osBuild: chooseField(buildCandidates),
    serial: chooseField(serialCandidates),
  };
}
