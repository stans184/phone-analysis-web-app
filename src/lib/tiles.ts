/**
 * 결과 화면의 요약 타일 6개(디스플레이 · 배터리 · 메모리·스토리지 · 카메라 · AP·통신 · 진단·기타)와 머리글 모델.
 * 플랫폼 차이는 여기서 흡수하고, 화면은 이 모델만 그린다 (순수 함수 → 단위 테스트).
 */
import type { IconName } from '../components/common/Icon';
import type { VendorId } from '../data/vendors';
import type { ChipInfo, Confidence, Field, HardwareReport, VendorMatch } from '../parsers/common/types';
import { formatMemory, formatNumber, formatPercent, formatStorage } from './format';

export type PartKey = 'display' | 'battery' | 'memory' | 'camera' | 'soc' | 'system';
export type DetailKey = PartKey | 'info';

export const HEALTH_THRESHOLD = 80;

export type TileBadge =
  | { kind: 'status'; tone: 'good' | 'warning'; icon: IconName; label: string }
  | { kind: 'confidence'; confidence: Confidence }
  | { kind: 'missing'; label: string };

export interface TileVendor {
  vendorId: VendorId | null;
  label: string;
  code: string | null;
}

export interface TileStat {
  label: string;
  value: string;
  estimated?: boolean;
}

export interface TileModel {
  key: PartKey;
  code: string;
  title: string;
  icon: IconName;
  /** 핵심 값 한 줄 */
  value: string;
  /** 보조 줄 — 타일이 낮으면 숨긴다 */
  sub?: string;
  /** 로고로 보여 줄 제조사 (중복 제거, 최대 3) — 비어 있으면 로고 자리에 '미확인' 표시 */
  vendors: TileVendor[];
  /** 같은 부품 개수 (2 이상이면 ×2 배지) */
  count: number;
  badge: TileBadge;
  /** 배터리: 미터 값과 숫자 위 라벨 */
  meter?: number;
  heroLabel?: string;
  /** 배터리: 타일이 충분히 높을 때 보여 줄 핵심 수치 (최대 4개) */
  stats?: TileStat[];
}

const vendorOf = (f: Field<VendorMatch> | Field<ChipInfo> | undefined): TileVendor | undefined => {
  if (!f) return undefined;
  const v = f.value;
  return 'label' in v ? { vendorId: v.vendorId, label: v.label, code: v.code } : { vendorId: v.vendorId, label: v.name, code: v.code };
};

const known = (v: TileVendor | undefined): v is TileVendor => !!v && (v.vendorId !== null || (v.label !== '미확인' && v.label !== ''));

/** 알려진 제조사만, 같은 제조사는 한 번만 */
function uniqueVendors(fields: (Field<VendorMatch> | Field<ChipInfo> | undefined)[], max = 3): TileVendor[] {
  const out: TileVendor[] = [];
  for (const f of fields) {
    const v = vendorOf(f);
    if (!known(v) || out.some((o) => (o.vendorId ?? o.label) === (v.vendorId ?? v.label))) continue;
    out.push(v);
    if (out.length === max) break;
  }
  return out;
}

const CONFIDENCE_RANK: Record<Confidence, number> = {
  confirmed: 0,
  derived: 1,
  estimated: 2,
};

/** 제조사를 알면 그중 가장 약한 신뢰도, 값은 있는데 제조사를 모르면 '미확인', 아무것도 없으면 '정보 없음' */
function vendorBadge(vendors: (Field<VendorMatch> | Field<ChipInfo> | undefined)[], ...others: (Field<unknown> | undefined)[]): TileBadge {
  const knownFields = vendors.filter((v): v is Field<VendorMatch> | Field<ChipInfo> => !!v && known(vendorOf(v)));
  if (knownFields.length) {
    const weakest = knownFields.reduce((a, b) => (CONFIDENCE_RANK[b.confidence] > CONFIDENCE_RANK[a.confidence] ? b : a));
    return { kind: 'confidence', confidence: weakest.confidence };
  }
  return vendors.some(Boolean) || others.some(Boolean) ? { kind: 'missing', label: '미확인' } : { kind: 'missing', label: '정보 없음' };
}

const join = (parts: (string | null | undefined)[]) => parts.filter((p): p is string => !!p).join(' · ');

export const HEALTH_LABEL = {
  asoc: '배터리 수명 (ASOC)',
  'nominal-design': '건강도 (계산값)',
  'state-of-health': '배터리 수명 (SOH)',
} as const;

function batteryTile(r: HardwareReport): TileModel {
  const [b] = r.batteries;
  const health = b?.healthPercent?.value ?? b?.maximumCapacityPercent?.value;
  const heroLabel = b?.healthMethod ? HEALTH_LABEL[b.healthMethod] : b?.maximumCapacityPercent ? 'iOS 표시 최대 용량' : '배터리 수명';
  const cycles = b?.cycleCount ? `사이클 ${formatNumber(b.cycleCount.value)}회${b.cycleCount.confidence === 'estimated' ? ' (추정)' : ''}` : null;
  const vendors = uniqueVendors(r.batteries.map((x) => x.vendor));
  const stats: TileStat[] = [];
  if (b?.cycleCount)
    stats.push({
      label: '충전 사이클',
      value: `${formatNumber(b.cycleCount.value)}회`,
      estimated: b.cycleCount.confidence === 'estimated',
    });
  if (b?.maxTemperature) stats.push({ label: '최고 온도', value: `${b.maxTemperature.value}°C` });
  const shownCapacity = b?.maximumCapacityPercent && b.healthPercent ? formatPercent(b.maximumCapacityPercent.value) : null;
  if (shownCapacity) stats.push({ label: 'iOS 표시', value: shownCapacity });
  if (b?.maxChargeCurrent)
    stats.push({
      label: '최대 충전 전류',
      value: `${formatNumber(b.maxChargeCurrent.value)}mA`,
      estimated: b.maxChargeCurrent.confidence === 'estimated',
    });
  if (b?.operatingHours)
    stats.push({
      label: '총 가동',
      value: `${formatNumber(b.operatingHours.value)}h`,
      estimated: true,
    });
  if (b?.designCapacity)
    stats.push({
      label: '설계 용량',
      value: `${formatNumber(b.designCapacity.value)}mAh`,
    });
  if (b?.nominalChargeCapacity)
    stats.push({
      label: '현재 최대',
      value: `${formatNumber(b.nominalChargeCapacity.value)}mAh`,
    });
  if (b?.firstUseDate) stats.push({ label: '첫 사용', value: b.firstUseDate.value });
  return {
    key: 'battery',
    code: 'P-02',
    title: '배터리',
    icon: 'battery',
    value: formatPercent(health) ?? '—',
    sub: join([cycles, b?.maxTemperature ? `최고 ${b.maxTemperature.value}°C` : null, vendors[0]?.label]) || undefined,
    vendors,
    count: r.batteries.length,
    badge:
      health === undefined
        ? { kind: 'missing', label: '정보 없음' }
        : health >= HEALTH_THRESHOLD
          ? { kind: 'status', tone: 'good', icon: 'checkCircle', label: '양호' }
          : {
              kind: 'status',
              tone: 'warning',
              icon: 'alert',
              label: '교체 권장',
            },
    meter: health,
    heroLabel,
    stats: stats.slice(0, 4),
  };
}

function displayTile(r: HardwareReport): TileModel {
  const [d] = r.displays;
  const vendors = uniqueVendors(r.displays.map((x) => x.vendor));
  const spec = d ? join([d.resolution?.value, d.refreshRate ? `${d.refreshRate.value}Hz` : null]) : '';
  return {
    key: 'display',
    code: 'P-01',
    title: '디스플레이',
    icon: 'display',
    value: !d ? '정보 없음' : vendors.length ? vendors.map((v) => v.label).join(' + ') : '제조사 미확인',
    sub: spec || (d?.vendor?.value.code ? `코드 ${d.vendor.value.code}` : d?.panelId?.value) || undefined,
    vendors,
    count: Math.max(r.displays.length, 1),
    badge: vendorBadge([d?.vendor], d?.panelId ?? d?.resolution ?? d?.panelSerial),
  };
}

/** 메모리(DRAM) + 스토리지(NAND/UFS): 로고 2개 + 두 용량 */
function memoryTile(r: HardwareReport): TileModel {
  const m = r.memory;
  const st = r.storage;
  const vendors = uniqueVendors([m.vendor, st.vendor], 2);
  const ram = formatMemory(m.sizeBytes?.value);
  const rom = formatStorage(st.capacityBytes?.value ?? r.device.capacityBytes?.value);
  return {
    key: 'memory',
    code: 'P-03',
    title: '메모리·스토리지',
    icon: 'chip',
    value: join([ram, rom]) || vendors.map((v) => v.label).join(' + ') || '정보 없음',
    sub: join([m.type?.value, st.standard?.value ?? st.cellType?.value.split(' ')[0]]) || join(vendors.map((v) => v.label)) || undefined,
    vendors,
    count: 1,
    badge: vendorBadge([m.vendor, st.vendor], m.sizeBytes, st.capacityBytes),
  };
}

function cameraTile(r: HardwareReport): TileModel {
  const back = r.cameras.filter((c) => c.role.startsWith('back')).length;
  const front = r.cameras.filter((c) => c.role.startsWith('front')).length;
  const maxMp = Math.max(0, ...r.cameras.map((c) => c.megapixels?.value ?? 0));
  const sensorVendor = r.cameraSensors.find((s) => s.vendor.value.vendorId)?.vendor;
  const vendors = uniqueVendors([...r.cameraSensors.map((s) => s.vendor), ...r.cameras.map((c) => c.vendor)]);
  const identified = r.cameras.filter((c) => c.vendor?.value.vendorId).length;
  const value = r.cameras.length ? `후면 ${back} · 전면 ${front}` : r.cameraCount ? `카메라 ${r.cameraCount.value}개` : '정보 없음';
  let sub: string | undefined;
  if (maxMp > 0) sub = join([`최대 ${maxMp}MP`, r.cameraSensors.length ? `센서 ${r.cameraSensors.length}종` : null]);
  else if (r.cameras.length) sub = identified ? `제조사 확인 ${identified}/${r.cameras.length}` : `모듈 시리얼 ${r.cameras.length}개`;
  return {
    key: 'camera',
    code: 'P-04',
    title: '카메라',
    icon: 'camera',
    value,
    sub,
    vendors,
    count: 1,
    badge:
      sensorVendor || identified
        ? { kind: 'confidence', confidence: 'estimated' }
        : r.cameras.length && maxMp > 0
          ? { kind: 'confidence', confidence: 'derived' }
          : r.cameras.length
            ? { kind: 'missing', label: '미확인' }
            : { kind: 'missing', label: '정보 없음' },
  };
}

/** AP 제조 공정 문자열('TSMC N3B', 'Samsung 4nm') → 파운드리 로고 */
function foundryOf(process: Field<string> | undefined): TileVendor | undefined {
  if (!process) return undefined;
  if (/^tsmc\b/i.test(process.value)) return { vendorId: 'tsmc', label: 'TSMC', code: null };
  if (/^samsung\b/i.test(process.value)) return { vendorId: 'samsung', label: 'Samsung Foundry', code: null };
  return undefined;
}

/** AP · 통신: AP 이름 + 공정 · 코어 + 모뎀 · Wi-Fi 칩 로고 */
function socTile(r: HardwareReport): TileModel {
  const { ap, process, cores, modem, wireless } = r.soc;
  const vendors = uniqueVendors([ap, modem, wireless], 4);
  const foundry = foundryOf(process);
  if (foundry && !vendors.some((v) => v.vendorId === foundry.vendorId)) vendors.splice(1, 0, foundry);
  // 타일 한 줄용 짧은 모뎀 이름: 칩 번호(SDX71M)가 있으면 그것, 아니면 이름에서 회사명·괄호 설명을 뺀다
  const short = (c: Field<ChipInfo> | undefined) => {
    if (!c) return null;
    if (c.value.code && /^(sdx|mdm)\d/i.test(c.value.code)) return c.value.code.toUpperCase();
    return c.value.name.replace(/^(Qualcomm|Samsung)\s+/, '').replace(/\s*\(.*\)$/, '');
  };
  return {
    key: 'soc',
    code: 'P-05',
    title: 'AP · 통신',
    icon: 'chip',
    value: ap?.value.name ?? '정보 없음',
    sub: join([process?.value, cores?.value.layout ?? (cores ? `${cores.value.total}코어` : null), modem ? `모뎀 ${short(modem)}` : null]) || undefined,
    vendors: vendors.slice(0, 3),
    count: 1,
    badge: ap ? { kind: 'confidence', confidence: ap.confidence } : vendorBadge([modem, wireless]),
  };
}

/** 진단 · 기타: 패닉 기록 · (Galaxy) Knox 보증 비트 · 기타 하드웨어 */
function systemTile(r: HardwareReport): TileModel {
  const { panics, warrantyBit, region, misc } = r.system;
  const tripped = warrantyBit !== undefined && warrantyBit.value !== '0x0';
  const panicCount = panics?.value.count;
  const value = panicCount === undefined ? '패닉 기록 미확인' : panicCount === 0 ? '패닉 0건' : `패닉 ${formatNumber(panicCount)}건`;
  // 기기 제조사 자신(iPhone 의 Apple 등)은 빼고, 근거가 강한(확인·계산) 제조사부터
  const maker = r.platform === 'iphone' ? 'apple' : 'samsung';
  const partVendors = misc
    .map((x) => x.vendor)
    .filter((v) => v && v.value.vendorId !== maker)
    .sort((a, b) => CONFIDENCE_RANK[a?.confidence ?? 'estimated'] - CONFIDENCE_RANK[b?.confidence ?? 'estimated']);
  const vendors = uniqueVendors(partVendors);
  let badge: TileBadge;
  if (tripped || (panicCount !== undefined && panicCount > 0))
    badge = {
      kind: 'status',
      tone: 'warning',
      icon: 'alert',
      label: '확인 필요',
    };
  else if (panicCount === 0)
    badge = {
      kind: 'status',
      tone: 'good',
      icon: 'checkCircle',
      label: '정상',
    };
  else badge = { kind: 'missing', label: '미확인' };
  return {
    key: 'system',
    code: 'P-06',
    title: '진단 · 기타',
    icon: 'shield',
    value,
    sub:
      join([
        warrantyBit ? `Knox ${warrantyBit.value}` : null,
        region ? (region.value.label ?? region.value.code) : null,
        misc.length ? `기타 HW ${misc.length}종` : null,
      ]) || undefined,
    vendors,
    count: 1,
    badge,
  };
}

/** 표시 순서: 디스플레이 · 배터리 · 메모리·스토리지 · 카메라 · AP·통신 · 진단·기타 */
export function buildTiles(report: HardwareReport): TileModel[] {
  return [displayTile(report), batteryTile(report), memoryTile(report), cameraTile(report), socTile(report), systemTile(report)];
}

export interface HeaderModel {
  title: string;
  /** 'iOS 26.1' · 'Android 16 · One UI 8.5' */
  os: string | null;
  code: string | null;
  capacity: string | null;
}

export function buildHeader(report: HardwareReport): HeaderModel {
  const d = report.device;
  const os =
    report.platform === 'galaxy'
      ? join([d.osVersion ? `Android ${d.osVersion.value}` : null, d.uiVersion ? `One UI ${d.uiVersion.value}` : null]) || null
      : d.osVersion
        ? `iOS ${d.osVersion.value}`
        : null;
  return {
    title: d.marketingName?.value ?? d.identifier?.value ?? '모델 미확인',
    os,
    code: d.identifier?.value ?? null,
    capacity: formatStorage(d.capacityBytes?.value),
  };
}
