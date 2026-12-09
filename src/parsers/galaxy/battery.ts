import { chooseField } from '../common/field';
import type { BatteryUnit, Field } from '../common/types';
import { round1 } from '../common/units';
import { allHits, fieldFrom, firstNumber, normalizeDate, type Found } from './common';
import type { GalaxyScan } from './scanner';

export const ASOC_NOTE =
  'Samsung 배터리 서비스가 저장한 ASOC 값입니다(설계 용량 대비 현재 최대 용량, %). 공개 문서가 없는 내부 값이라 커뮤니티 해석을 따릅니다.';
export const USAGE_NOTE =
  'mSavedBatteryUsage ÷ 100 을 충전 사이클로 보는 커뮤니티 해석을 따른 추정값입니다. 충전기 연결 횟수로 보는 해석도 있습니다.';

function batteryKey(scans: GalaxyScan[], test: (key: string) => boolean): (Found & { key: string; value: string })[] {
  const out: (Found & { key: string; value: string })[] = [];
  for (const scan of scans) {
    for (const [key, hit] of scan.battery) if (test(key)) out.push({ scan, hit, key, value: hit.groups[2]?.trim() ?? '' });
  }
  return out;
}

/** 값이 숫자인 후보만 남긴다 (n 이 number 로 좁혀진다) */
function numbered(list: (Found & { key: string; value: string })[]): { f: Found & { key: string; value: string }; n: number }[] {
  const out: { f: Found & { key: string; value: string }; n: number }[] = [];
  for (const f of list) {
    const n = firstNumber(f.value);
    if (n !== null) out.push({ f, n });
  }
  return out;
}

function dateField(found: (Found & { key?: string; value: string }) | undefined, label: string): Field<string> | undefined {
  if (!found) return undefined;
  const date = normalizeDate(found.value);
  if (!date) return undefined;
  return fieldFrom(found, date, date === found.value ? 'confirmed' : 'derived', date === found.value ? undefined : `${label} ${found.value} → ${date}`);
}

/** dumpsys battery · Health HAL · batterystats 에서 배터리 정보를 모은다. 값이 하나도 없으면 null */
export function extractGalaxyBattery(scans: GalaxyScan[]): BatteryUnit | null {
  const unit: BatteryUnit = { role: 'single', roleLabel: '배터리' };

  // 수명: mSavedBatteryAsoc → Health HAL batteryStateOfHealth
  const asoc = numbered(batteryKey(scans, (k) => k === 'mSavedBatteryAsoc')).find(({ n }) => n > 0 && n <= 110);
  if (asoc) {
    unit.healthPercent = fieldFrom(asoc.f, asoc.n, 'confirmed', ASOC_NOTE);
    unit.healthMethod = 'asoc';
  } else {
    const soh = allHits(scans, (s) => s.healthStateOfHealth).find((f) => Number(f.hit.groups[1]) > 0);
    if (soh) {
      unit.healthPercent = fieldFrom(soh, Number(soh.hit.groups[1]), 'confirmed', 'Android Health HAL 의 batteryStateOfHealth 값입니다.');
      unit.healthMethod = 'state-of-health';
    }
  }

  // 사용량 → 사이클
  const usage = numbered(batteryKey(scans, (k) => k === 'mSavedBatteryUsage')).find(({ n }) => n >= 0);
  if (usage) unit.usageRaw = fieldFrom(usage.f, usage.n);

  const cycles: Field<number>[] = [];
  for (const f of allHits(scans, (s) => s.healthCycleCount)) cycles.push(fieldFrom(f, Number(f.hit.groups[1])));
  for (const f of batteryKey(scans, (k) => /cycle/i.test(k))) {
    const n = firstNumber(f.value);
    if (n !== null && n >= 0) cycles.push(fieldFrom(f, n));
  }
  if (usage) cycles.push(fieldFrom(usage.f, Math.floor(usage.n / 100), 'estimated', `${USAGE_NOTE} (${usage.n} ÷ 100)`));
  unit.cycleCount = chooseField(cycles);

  // 최고 온도: 안드로이드 배터리 온도는 0.1°C 단위로 기록되는 경우가 많다.
  const temp = numbered(batteryKey(scans, (k) => k === 'mSavedBatteryMaxTemp')).find(({ n }) => n > 0);
  if (temp) {
    const tenth = temp.n >= 100;
    unit.maxTemperature = fieldFrom(
      temp.f,
      tenth ? round1(temp.n / 10) : temp.n,
      tenth ? 'derived' : 'confirmed',
      tenth ? `원문 ${temp.n} 을 0.1°C 단위로 보고 ÷10 (안드로이드 배터리 온도 표기 관례)` : undefined,
    );
  }

  // 최대 전류: mSavedBatteryMaxCurrent (mA 로 기록 — 음수는 방전 방향이라 절댓값)
  const current = numbered(batteryKey(scans, (k) => k === 'mSavedBatteryMaxCurrent')).find(({ n }) => n !== 0);
  if (current) {
    const mA = Math.abs(current.n);
    unit.maxChargeCurrent = fieldFrom(current.f, mA, 'confirmed', '배터리 서비스가 저장한 최대 전류 기록 (mA 단위로 표시)');
  }

  // 설계 용량: Health HAL(µAh) → dumpsys battery 의 design 키 → batterystats(power_profile)
  const design: Field<number>[] = [];
  for (const f of allHits(scans, (s) => s.healthDesignUah)) {
    const uah = Number(f.hit.groups[1]);
    if (uah > 100000) design.push(fieldFrom(f, Math.round(uah / 1000), 'derived', `batteryFullChargeDesignCapacityUah ${uah} µAh ÷ 1000`));
  }
  for (const f of batteryKey(scans, (k) => /design/i.test(k))) {
    const n = firstNumber(f.value);
    if (n === null || n <= 0) continue;
    if (n > 100000) design.push(fieldFrom(f, Math.round(n / 1000), 'derived', `${f.key} ${n} µAh ÷ 1000`));
    else if (n >= 500) design.push(fieldFrom(f, n));
  }
  for (const f of allHits(scans, (s) => s.statsCapacity)) {
    const n = Number(f.hit.groups[1] ?? f.hit.groups[2]);
    if (n >= 500) design.push(fieldFrom(f, n, 'confirmed', 'batterystats 의 배터리 용량(제조사 power_profile 설계값)'));
  }
  unit.designCapacity = chooseField(design);

  // 최초 사용일 · 제조일
  const firstUse = batteryKey(scans, (k) => /first.?use/i.test(k))[0];
  const healthFirst = allHits(scans, (s) => s.healthFirstUse)[0];
  unit.firstUseDate = chooseField([
    dateField(firstUse, firstUse?.key ?? ''),
    healthFirst ? dateField({ ...healthFirst, value: healthFirst.hit.groups[1] }, 'batteryFirstUsageSeconds') : undefined,
  ]);
  const made = batteryKey(scans, (k) => /manufactur|^LLB MAN|mfg/i.test(k))[0];
  const healthMade = allHits(scans, (s) => s.healthManufactured)[0];
  unit.manufactureDate = chooseField([
    dateField(made, made?.key ?? ''),
    healthMade ? dateField({ ...healthMade, value: healthMade.hit.groups[1] }, 'batteryManufacturingDateSeconds') : undefined,
  ]);

  const hasAny = Object.entries(unit).some(([k, v]) => k !== 'role' && k !== 'roleLabel' && v !== undefined);
  return hasAny ? unit : null;
}
