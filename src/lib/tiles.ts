/**
 * 결과 화면의 요약 타일 5개(배터리·디스플레이·메모리·스토리지·카메라)와 머리글 모델.
 * 플랫폼 차이는 여기서 흡수하고, 화면은 이 모델만 그린다 (순수 함수 → 단위 테스트).
 */
import type { IconName } from '../components/common/Icon';
import type { VendorId } from '../data/vendors';
import type { Confidence, Field, HardwareReport, SocInfo, VendorMatch } from '../parsers/common/types';
import { formatMemory, formatNumber, formatPercent, formatStorage } from './format';

export type PartKey = 'battery' | 'display' | 'memory' | 'storage' | 'camera';
export type DetailKey = PartKey | 'info';
export const PART_KEYS: PartKey[] = ['battery', 'display', 'memory', 'storage', 'camera'];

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
  /** 메모리 타일에 함께 보여 줄 AP */
  soc?: SocInfo;
}

const vendorOf = (f: Field<VendorMatch> | undefined): TileVendor | undefined =>
  f ? { vendorId: f.value.vendorId, label: f.value.label, code: f.value.code } : undefined;

const known = (v: TileVendor | undefined): v is TileVendor => !!v && (v.vendorId !== null || (v.label !== '미확인' && v.label !== ''));

/** 알려진 제조사만, 같은 제조사는 한 번만 */
function uniqueVendors(fields: (Field<VendorMatch> | undefined)[], max = 3): TileVendor[] {
  const out: TileVendor[] = [];
  for (const f of fields) {
    const v = vendorOf(f);
    if (!known(v) || out.some((o) => (o.vendorId ?? o.label) === (v.vendorId ?? v.label))) continue;
    out.push(v);
    if (out.length === max) break;
  }
  return out;
}

/** 제조사를 알면 그 신뢰도, 값은 있는데 제조사를 모르면 '미확인', 아무것도 없으면 '정보 없음' */
function vendorBadge(vendor: Field<VendorMatch> | undefined, other?: Field<unknown>): TileBadge {
  if (vendor && known(vendorOf(vendor))) return { kind: 'confidence', confidence: vendor.confidence };
  return vendor || other ? { kind: 'missing', label: '미확인' } : { kind: 'missing', label: '정보 없음' };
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
  if (b?.cycleCount) stats.push({ label: '충전 사이클', value: `${formatNumber(b.cycleCount.value)}회`, estimated: b.cycleCount.confidence === 'estimated' });
  if (b?.maxTemperature) stats.push({ label: '최고 온도', value: `${b.maxTemperature.value}°C` });
  if (b?.maximumCapacityPercent && b.healthPercent) stats.push({ label: 'iOS 표시', value: formatPercent(b.maximumCapacityPercent.value)! });
  if (b?.designCapacity) stats.push({ label: '설계 용량', value: `${formatNumber(b.designCapacity.value)}mAh` });
  if (b?.nominalChargeCapacity) stats.push({ label: '현재 최대', value: `${formatNumber(b.nominalChargeCapacity.value)}mAh` });
  if (b?.firstUseDate) stats.push({ label: '첫 사용', value: b.firstUseDate.value });
  return {
    key: 'battery',
    code: 'P-01',
    title: '배터리',
    icon: 'battery',
    value: health === undefined ? '—' : formatPercent(health)!,
    sub: join([cycles, b?.maxTemperature ? `최고 ${b.maxTemperature.value}°C` : null, vendors[0]?.label]) || undefined,
    vendors,
    count: r.batteries.length,
    badge:
      health === undefined
        ? { kind: 'missing', label: '정보 없음' }
        : health >= HEALTH_THRESHOLD
          ? { kind: 'status', tone: 'good', icon: 'checkCircle', label: '양호' }
          : { kind: 'status', tone: 'warning', icon: 'alert', label: '교체 권장' },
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
    code: 'P-02',
    title: '디스플레이',
    icon: 'display',
    value: !d ? '정보 없음' : vendors.length ? vendors.map((v) => v.label).join(' + ') : '제조사 미확인',
    sub: spec || (d?.vendor?.value.code ? `코드 ${d.vendor.value.code}` : d?.panelId?.value) || undefined,
    vendors,
    count: Math.max(r.displays.length, 1),
    badge: vendorBadge(d?.vendor, d?.panelId ?? d?.resolution ?? d?.panelSerial),
  };
}

function memoryTile(r: HardwareReport): TileModel {
  const m = r.memory;
  const vendors = uniqueVendors([m.vendor]);
  const soc = r.device.soc?.value;
  return {
    key: 'memory',
    code: 'P-03',
    title: soc ? '메모리 · AP' : '메모리',
    icon: 'chip',
    value: join([formatMemory(m.sizeBytes?.value), m.type?.value]) || vendors[0]?.label || '정보 없음',
    sub: soc ? `AP ${soc.name}` : (vendors[0]?.label ?? '제조사 미확인'),
    vendors,
    count: 1,
    badge: vendorBadge(m.vendor, m.sizeBytes),
    soc,
  };
}

function storageTile(r: HardwareReport): TileModel {
  const s = r.storage;
  const vendors = uniqueVendors([s.vendor]);
  const capacity = formatStorage(s.capacityBytes?.value ?? r.device.capacityBytes?.value);
  return {
    key: 'storage',
    code: 'P-04',
    title: '스토리지',
    icon: 'storage',
    value: join([capacity, s.standard?.value ?? s.cellType?.value.split(' ')[0]]) || vendors[0]?.label || '정보 없음',
    sub: join([vendors[0]?.label, s.model?.value]) || '제조사 미확인',
    vendors,
    count: 1,
    badge: vendorBadge(s.vendor, s.capacityBytes),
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
    code: 'P-05',
    title: '카메라',
    icon: 'camera',
    value,
    sub,
    vendors,
    count: 1,
    badge: sensorVendor
      ? { kind: 'confidence', confidence: 'estimated' }
      : r.cameras.length && maxMp > 0
        ? { kind: 'confidence', confidence: 'derived' }
        : r.cameras.length
          ? { kind: 'missing', label: '미확인' }
          : { kind: 'missing', label: '정보 없음' },
  };
}

export function buildTiles(report: HardwareReport): TileModel[] {
  return [batteryTile(report), displayTile(report), memoryTile(report), storageTile(report), cameraTile(report)];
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
