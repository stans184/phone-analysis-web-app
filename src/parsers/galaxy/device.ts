import { galaxyModelFor } from '../../data/deviceModels';
import { QUALCOMM_PLATFORMS, SOC_MODELS, socKey, socVendorFrom } from '../../data/socModels';
import { VENDORS } from '../../data/vendors';
import { chooseField } from '../common/field';
import type { DeviceSection, Field, SocInfo } from '../common/types';
import { fieldFrom, propHits } from './common';
import type { GalaxyScan } from './scanner';

const MODEL_KEYS = ['ro.product.model', 'ro.product.vendor.model', 'ro.product.system.model', 'ro.product.odm.model', 'ro.boot.em.model'];

/** ro.build.version.oneui: 80000 → '8.0', 60101 → '6.1.1' */
export function decodeOneUi(raw: string): string | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 10000) return null;
  const major = Math.floor(n / 10000);
  const minor = Math.floor((n % 10000) / 100);
  const patch = n % 100;
  return `${major}.${minor}${patch ? `.${patch}` : ''}`;
}

function socFromScans(scans: GalaxyScan[]): Field<SocInfo> | undefined {
  const candidates: Field<SocInfo>[] = [];
  const manufacturer = propHits(scans, ['ro.soc.manufacturer'])[0]?.value;

  for (const found of propHits(scans, ['ro.soc.model'])) {
    const key = socKey(found.value);
    const model = key ? SOC_MODELS[key] : undefined;
    const vendorId = model?.vendorId ?? socVendorFrom(manufacturer, found.value);
    candidates.push(
      fieldFrom<SocInfo>(
        found,
        { vendorId, name: model?.name ?? `${manufacturer ? `${manufacturer} ` : ''}${found.value}`, code: found.value },
        model ? 'derived' : 'confirmed',
        model ? `ro.soc.model ${found.value} → ${model.name} (AP 코드표${model.note ? `, ${model.note}` : ''})` : 'AP 코드표에 없는 코드라 원문을 표시합니다.',
      ),
    );
  }

  for (const found of propHits(scans, ['ro.board.platform', 'ro.hardware.chipname', 'ro.chipname'])) {
    const key = socKey(found.value);
    const viaPlatform = QUALCOMM_PLATFORMS[found.value.toLowerCase()];
    const code = key ?? viaPlatform ?? null;
    const model = code ? SOC_MODELS[code] : undefined;
    if (!model) continue;
    candidates.push(
      fieldFrom<SocInfo>(
        found,
        { vendorId: model.vendorId, name: model.name, code },
        key ? 'derived' : 'estimated',
        key
          ? `${found.key} ${found.value} → ${model.name}`
          : `플랫폼 코드명 ${found.value} → ${code} (${model.name}) — 코드명 기반 추정`,
      ),
    );
  }
  // 이름이 같은 후보는 근거로 합친다 (코드 표기 차이 'SM8750' vs 'sun' 은 같은 칩)
  const byName = chooseField(candidates.map((c) => ({ ...c, value: c.value.name })));
  if (!byName) return undefined;
  const primary = candidates.find((c) => c.value.name === byName.value)!;
  return { ...primary, evidence: byName.evidence, alternates: byName.alternates };
}

export function extractGalaxyDevice(scans: GalaxyScan[]): DeviceSection {
  const models = propHits(scans, MODEL_KEYS).filter((f) => f.value.length >= 3);
  // SM- 코드를 가진 값을 먼저 (일부 기기는 ro.product.model 에 마케팅 이름을 넣는다)
  models.sort((a, b) => Number(/^SM-/i.test(b.value)) - Number(/^SM-/i.test(a.value)));
  const identifier = chooseField(models.map((f) => fieldFrom(f, f.value.toUpperCase())));

  const nameCandidates: Field<string>[] = [];
  for (const f of propHits(scans, ['ro.product.marketname'])) {
    if (/galaxy/i.test(f.value)) nameCandidates.push(fieldFrom(f, f.value));
  }
  if (identifier) {
    const model = galaxyModelFor(identifier.value);
    if (model) {
      nameCandidates.push({
        value: model.name,
        confidence: 'derived',
        evidence: identifier.evidence,
        note: `${identifier.value} → ${model.key} → 모델명 표${model.note ? ` (${model.note})` : ''}`,
      });
    }
  }

  const oneUi = propHits(scans, ['ro.build.version.oneui'])
    .map((f) => {
      const v = decodeOneUi(f.value);
      return v ? fieldFrom(f, v, 'derived', `ro.build.version.oneui ${f.value} → One UI ${v}`) : null;
    })
    .filter(Boolean);

  const builds = propHits(scans, ['ro.build.PDA', 'ro.build.display.id']).map((f) => fieldFrom(f, f.value));
  for (const scan of scans) {
    if (scan.headerBuild) builds.push(fieldFrom({ scan, hit: scan.headerBuild }, scan.headerBuild.groups[1]));
  }

  return {
    identifier,
    marketingName: chooseField(nameCandidates),
    hardwareModel: chooseField(propHits(scans, ['ro.product.device', 'ro.product.vendor.device']).map((f) => fieldFrom(f, f.value))),
    osVersion: chooseField(propHits(scans, ['ro.build.version.release_or_codename', 'ro.build.version.release']).map((f) => fieldFrom(f, f.value))),
    uiVersion: chooseField(oneUi),
    osBuild: chooseField(builds),
    securityPatch: chooseField(propHits(scans, ['ro.build.version.security_patch']).map((f) => fieldFrom(f, f.value))),
    serial: chooseField(propHits(scans, ['ro.serialno', 'ro.boot.serialno']).map((f) => fieldFrom(f, f.value))),
    soc: socFromScans(scans),
  };
}

export function socLabel(soc: SocInfo): string {
  if (soc.vendorId === 'qualcomm' || soc.vendorId === 'exynos' || soc.vendorId === 'mediatek') return soc.name;
  return soc.vendorId ? `${VENDORS[soc.vendorId].name} ${soc.name}` : soc.name;
}
