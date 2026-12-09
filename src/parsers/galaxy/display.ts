import type { GalaxyModel } from '../../data/deviceModels';
import { GALAXY_PANEL_PREFIXES, matchPrefix, PANEL_VENDOR_NAMES, PNP_NOT_PANEL, PNP_PANEL_VENDORS, PREFIX_SOURCE_LABEL } from '../../data/partMappings';
import { chooseField, makeField } from '../common/field';
import type { DisplayUnit, Evidence, Field, PartRole, VendorMatch } from '../common/types';
import { allHits, fieldFrom, type Found } from './common';
import { hitEvidence, type GalaxyScan } from './scanner';

interface PhysicalDisplay {
  id: string;
  width?: number;
  height?: number;
  refresh?: number;
  resolutionFound?: Found;
  sf?: Found;
}

/** 패널 줄의 위치 단서: 커버(바깥) 화면이면 true */
const COVER_HINT = /\b(sub|cover|outer|second(ary)?|panel1|lcd1|disp1|front_?panel)\b|\[sub\]/i;

/** 패널 이름(SDC_AMF762TV01 등) → 제조사 추정 */
export function panelVendor(panelName: Field<string>): Field<VendorMatch> {
  const name = panelName.value.toUpperCase();
  const rule = matchPrefix(GALAXY_PANEL_PREFIXES, name);
  if (rule) {
    return makeField<VendorMatch>(
      { vendorId: rule.vendorId, label: rule.label, code: rule.prefix, basis: 'part', source: PREFIX_SOURCE_LABEL[rule.source] },
      'estimated',
      panelName.evidence,
      `패널 이름 ${panelName.value} 의 앞부분 ${rule.prefix} → ${rule.label} (${PREFIX_SOURCE_LABEL[rule.source]} 기반 추정)`,
    );
  }
  const prefix = Object.keys(PANEL_VENDOR_NAMES).find((p) => name.startsWith(p));
  if (prefix) {
    return makeField<VendorMatch>(
      { vendorId: null, label: PANEL_VENDOR_NAMES[prefix], code: prefix, basis: 'part', source: PREFIX_SOURCE_LABEL.naming },
      'estimated',
      panelName.evidence,
      `패널 이름 앞부분 ${prefix} → ${PANEL_VENDOR_NAMES[prefix]} (로고 없음, 명명 규칙 기반 추정)`,
    );
  }
  const code = name.split(/[_\s]/)[0].slice(0, 6);
  return makeField<VendorMatch>(
    { vendorId: null, label: '미확인', code, basis: 'none' },
    'estimated',
    panelName.evidence,
    `패널 이름 ${panelName.value} 로는 제조사를 판별하지 못했습니다.`,
  );
}

function pnpVendor(found: Found): Field<VendorMatch> | undefined {
  const pnp = found.hit.groups[4]?.toUpperCase();
  if (!pnp) return undefined;
  const evidence: Evidence[] = [hitEvidence(found.scan.file, found.hit)];
  const known = PNP_PANEL_VENDORS[pnp];
  if (known) {
    return makeField<VendorMatch>(
      { vendorId: known[0], label: known[1], code: pnp, basis: 'pnp', source: 'EDID PNP 제조사 코드' },
      'estimated',
      evidence,
      `SurfaceFlinger pnpId ${pnp} → ${known[1]} (EDID 제조사 코드 기반 추정)`,
    );
  }
  return makeField<VendorMatch>(
    { vendorId: null, label: '미확인', code: pnp, basis: 'none' },
    'estimated',
    evidence,
    PNP_NOT_PANEL[pnp]
      ? `pnpId ${pnp} 는 ${PNP_NOT_PANEL[pnp]}이라 패널 제조사를 뜻하지 않습니다.`
      : `pnpId ${pnp} 는 패널 제조사 코드표에 없습니다.`,
  );
}

function roleLabels(count: number, form: GalaxyModel['form'] | null): { role: PartRole; label: string }[] {
  if (count <= 1) return [{ role: 'single', label: '디스플레이' }];
  if (form === 'fold') return [{ role: 'main', label: '메인 (안쪽)' }, { role: 'cover', label: '커버 (바깥)' }];
  if (form === 'flip') return [{ role: 'main', label: '메인' }, { role: 'cover', label: '커버 (바깥)' }];
  return Array.from({ length: count }, (_, i) => ({ role: i === 0 ? 'main' : 'secondary', label: `디스플레이 ${i + 1}` }) as const);
}

/**
 * 디스플레이 목록: dumpsys display 의 내장 화면(local:) + SurfaceFlinger 의 pnpId + 패널 이름 줄을 합친다.
 * 화면이 둘이면 면적이 큰 쪽을 메인으로 둔다.
 */
export function extractGalaxyDisplays(scans: GalaxyScan[], form: GalaxyModel['form'] | null): DisplayUnit[] {
  const physical = new Map<string, PhysicalDisplay>();
  const get = (id: string): PhysicalDisplay => {
    const existing = physical.get(id);
    if (existing) return existing;
    const created: PhysicalDisplay = { id };
    physical.set(id, created);
    return created;
  };

  for (const f of allHits(scans, (s) => s.displayDevices)) {
    const id = f.hit.groups[2].replace('local:', '');
    const d = get(id);
    if (d.resolutionFound) continue;
    d.width = Number(f.hit.groups[3]);
    d.height = Number(f.hit.groups[4]);
    d.refresh = Number(f.hit.groups[5]) || undefined;
    d.resolutionFound = f;
  }
  for (const f of allHits(scans, (s) => s.sfDisplays)) {
    const d = get(f.hit.groups[1]);
    d.sf ??= f;
  }

  const ordered = [...physical.values()].sort((a, b) => (b.width ?? 0) * (b.height ?? 0) - (a.width ?? 0) * (a.height ?? 0));

  // 패널 이름: 값별로 묶고, 커버 단서가 있는 줄은 커버로
  const panelMain: Field<string>[] = [];
  const panelCover: Field<string>[] = [];
  for (const f of allHits(scans, (s) => s.panels)) {
    const value = f.hit.groups[2].trim();
    if (/^(0x)?0+$|^null$|^none$/i.test(value)) continue;
    (COVER_HINT.test(f.hit.text) ? panelCover : panelMain).push(fieldFrom(f, value));
  }

  const count = Math.max(ordered.length, panelCover.length ? 2 : panelMain.length ? 1 : 0);
  if (count === 0) return [];
  const labels = roleLabels(count, form);

  return labels.map(({ role, label }, i) => {
    const d = ordered[i];
    const unit: DisplayUnit = { role, roleLabel: label };
    const panels = role === 'cover' ? panelCover : i === 0 ? panelMain : [];
    unit.panelId = chooseField(panels);
    if (d?.resolutionFound && d.width && d.height) {
      unit.resolution = fieldFrom(d.resolutionFound, `${d.width}×${d.height}`);
      if (d.refresh) {
        unit.refreshRate = fieldFrom(d.resolutionFound, d.refresh, 'derived', 'dumpsys display 의 지원 모드 중 최대 주사율');
      }
    }
    const byPanel = unit.panelId ? panelVendor(unit.panelId) : undefined;
    const byPnp = d?.sf ? pnpVendor(d.sf) : undefined;
    // 패널 이름으로 판별되면 그걸, 아니면 pnpId 로. 둘 다 실패하면 실패 사유가 담긴 쪽을 남긴다.
    const decided = (f?: Field<VendorMatch>) => !!f && f.value.basis !== 'none';
    unit.vendor = decided(byPanel) ? byPanel : decided(byPnp) ? byPnp : (byPanel ?? byPnp);
    return unit;
  });
}
