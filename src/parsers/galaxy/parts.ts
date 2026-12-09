import { CAMERA_SENSOR_NAMES, CAMERA_SENSOR_PREFIXES, DRAM_JEDEC_IDS, matchPrefix, PREFIX_SOURCE_LABEL, UFS_MODEL_PREFIXES } from '../../data/partMappings';
import { VENDORS, vendorFromName } from '../../data/vendors';
import { chooseField, makeField, nameVendorMatch } from '../common/field';
import type { CameraModule, CameraSensor, Field, MemorySection, StorageSection, VendorMatch } from '../common/types';
import { allHits, fieldFrom, firstNumber } from './common';
import { hitEvidence, type CameraDraft, type GalaxyScan } from './scanner';

/* ---------------- 메모리 ---------------- */

export function extractGalaxyMemory(scans: GalaxyScan[]): MemorySection {
  const sizes: Field<number>[] = [];
  for (const f of allHits(scans, (s) => s.memTotal)) {
    const kb = Number(f.hit.groups[1]);
    if (kb > 0) sizes.push(fieldFrom(f, kb * 1024, 'derived', 'MemTotal 은 커널이 쓸 수 있는 메모리라 탑재 용량보다 조금 작습니다. 제품 등급으로 반올림해 표시합니다.'));
  }
  for (const f of allHits(scans, (s) => s.dumpsysTotalRam)) {
    const kb = Number(f.hit.groups[1].replace(/,/g, ''));
    if (kb > 0) sizes.push(fieldFrom(f, kb * 1024, 'derived', 'dumpsys meminfo 의 Total RAM (제품 등급으로 반올림)'));
  }

  const vendors: Field<VendorMatch>[] = [];
  for (const f of allHits(scans, (s) => s.ddrVendor)) {
    const raw = f.hit.groups[1].trim();
    const num = /^(0x[0-9a-f]+|\d{1,3})$/i.test(raw) ? Number(raw) : null;
    if (num !== null) {
      const id = DRAM_JEDEC_IDS[num & 0xff] ?? null;
      const code = `0x${(num & 0xff).toString(16).padStart(2, '0').toUpperCase()}`;
      vendors.push(
        fieldFrom<VendorMatch>(
          f,
          { vendorId: id, label: id ? VENDORS[id].name : '미확인', code, basis: 'jedec' },
          'derived',
          `JEDEC 제조사 ID ${code}${id ? ` → ${VENDORS[id].name}` : ' (매핑 없음)'}`,
        ),
      );
      continue;
    }
    const id = vendorFromName(raw);
    vendors.push(fieldFrom(f, nameVendorMatch(raw, id), 'confirmed', id ? undefined : `로그의 제조사 문자열 "${raw}" 를 매핑하지 못했습니다.`));
  }

  const types = allHits(scans, (s) => s.ddrType).map((f) => fieldFrom(f, `LPDDR${f.hit.groups[1].toUpperCase()}`));
  return { vendor: chooseField(vendors), sizeBytes: chooseField(sizes), type: chooseField(types) };
}

/* ---------------- 스토리지 (UFS) ---------------- */

export function extractGalaxyStorage(scans: GalaxyScan[]): StorageSection {
  const out: StorageSection = {};
  // 'scsi 0:0:0:0: Direct-Access     SAMSUNG  KLUFG8RHGB-B0E1  0400 PQ: 0 ANSI: 6' — LUN 0 을 우선
  const scsi = allHits(scans, (s) => s.scsi).sort((a, b) => Number(a.hit.groups[1]) - Number(b.hit.groups[1]));
  const vendors: Field<VendorMatch>[] = [];
  for (const f of scsi) {
    const vendorText = f.hit.groups[2];
    const id = vendorFromName(vendorText);
    if (id && id !== 'apple') vendors.push(fieldFrom(f, nameVendorMatch(vendorText, id, 'SCSI 장치 vendor 필드'), 'confirmed', `UFS 장치의 vendor 필드 "${vendorText}"`));
  }
  out.model = chooseField(scsi.map((f) => fieldFrom(f, f.hit.groups[3])));
  out.firmware = chooseField(scsi.map((f) => fieldFrom(f, f.hit.groups[4])));
  if (!vendors.length && out.model) {
    const rule = matchPrefix(UFS_MODEL_PREFIXES, out.model.value);
    vendors.push(
      makeField<VendorMatch>(
        rule
          ? { vendorId: rule.vendorId, label: rule.label, code: rule.prefix, basis: 'part', source: PREFIX_SOURCE_LABEL[rule.source] }
          : { vendorId: null, label: scsi[0].hit.groups[2] || '미확인', code: scsi[0].hit.groups[2] || null, basis: 'none' },
        'estimated',
        out.model.evidence,
        rule
          ? `UFS 모델 번호 ${out.model.value} 의 앞부분 ${rule.prefix} → ${rule.label} (명명 규칙 기반 추정)`
          : `vendor 필드 "${scsi[0].hit.groups[2]}" 와 모델 번호로 제조사를 판별하지 못했습니다.`,
      ),
    );
  }
  out.vendor = chooseField(vendors);

  // 용량: 가장 큰 UFS 논리 유닛(LU) → 없으면 데이터 파티션 크기
  const sizes: Field<number>[] = [];
  const blocks = allHits(scans, (s) => s.blocks)
    .map((f) => ({ f, bytes: Number(f.hit.groups[2]) * Number(f.hit.groups[3]) }))
    .sort((a, b) => b.bytes - a.bytes);
  if (blocks[0] && blocks[0].bytes > 1e9) {
    const { f, bytes } = blocks[0];
    sizes.push(fieldFrom(f, bytes, 'derived', `가장 큰 UFS 논리 유닛 [${f.hit.groups[1]}] ${f.hit.groups[2]} × ${f.hit.groups[3]}바이트 → 제품 등급으로 반올림`));
  }
  for (const f of allHits(scans, (s) => s.dataTotal)) {
    const kb = Number(f.hit.groups[2]);
    if (kb > 0) sizes.push(fieldFrom(f, kb * 1024, 'estimated', '데이터 파티션 크기로 추정한 값입니다 (시스템 영역 제외).'));
  }
  out.capacityBytes = chooseField(sizes);
  out.standard = chooseField(allHits(scans, (s) => s.ufsStandard).map((f) => fieldFrom(f, `UFS ${f.hit.groups[1]}`)));
  return out;
}

/* ---------------- 카메라 ---------------- */

function megapixels(w: number, h: number): number {
  const mp = (w * h) / 1e6;
  return mp >= 10 ? Math.round(mp) : Math.round(mp * 10) / 10;
}

type PixelSize = NonNullable<CameraDraft['pixelArray']>;

/** 앞/뒤 방향과 화소 크기가 확인된 물리 카메라 */
interface PhysicalCamera {
  file: string;
  draft: CameraDraft;
  facing: 'back' | 'front';
  size: PixelSize;
}

function cameraModule(cam: PhysicalCamera, index: number, total: number): CameraModule {
  const { file, draft, size } = cam;
  const back = cam.facing === 'back';
  const mp = megapixels(size.width, size.height);
  const tag = draft.pixelArrayMax ? 'pixelArraySizeMaximumResolution' : 'pixelArraySize';
  return {
    role: back ? 'back' : 'front',
    roleLabel: `${back ? '후면' : '전면'} 카메라${total > 1 ? ` ${index + 1}` : ''}`,
    key: `camera ${draft.id}`,
    megapixels: makeField(
      mp,
      'derived',
      [hitEvidence(file, size.hit), ...(draft.facing ? [hitEvidence(file, draft.facing.hit)] : [])],
      `${tag} ${size.width}×${size.height} → ${mp}MP${draft.pixelArrayMax ? '' : ' (앱에 공개된 해상도 기준이라 실제 센서 화소보다 작을 수 있습니다)'}`,
    ),
  };
}

export function extractGalaxyCameras(scans: GalaxyScan[]): { cameras: CameraModule[]; sensors: CameraSensor[]; count?: Field<number> } {
  const modules: PhysicalCamera[] = [];
  const seen = new Set<string>();
  for (const scan of scans) {
    for (const draft of scan.cameras) {
      const size = draft.pixelArrayMax ?? draft.pixelArray;
      const facing = draft.facing?.value;
      // 여러 물리 카메라를 묶은 논리 카메라는 개수에서 뺀다.
      if (draft.logical || !size || (facing !== 'back' && facing !== 'front')) continue;
      const key = `${facing}:${size.width}x${size.height}:${(draft.focalLengths ?? []).join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      modules.push({ file: scan.file, draft, facing, size });
    }
  }
  const byArea = (a: PhysicalCamera, b: PhysicalCamera) => b.size.width * b.size.height - a.size.width * a.size.height;
  const backs = modules.filter((m) => m.facing === 'back').sort(byArea);
  const fronts = modules.filter((m) => m.facing === 'front').sort(byArea);
  const cameras = [...backs.map((m, i) => cameraModule(m, i, backs.length)), ...fronts.map((m, i) => cameraModule(m, i, fronts.length))];

  const sensors: CameraSensor[] = [];
  for (const f of allHits(scans, (s) => s.sensors)) {
    const name = fieldFrom(f, f.hit.groups[1]);
    const rule = matchPrefix(CAMERA_SENSOR_PREFIXES, name.value);
    const other = Object.keys(CAMERA_SENSOR_NAMES).find((p) => name.value.startsWith(p));
    const otherLabel = other ? CAMERA_SENSOR_NAMES[other] : null;
    const vendor = makeField<VendorMatch>(
      rule
        ? { vendorId: rule.vendorId, label: rule.label, code: rule.prefix, basis: 'part', source: PREFIX_SOURCE_LABEL[rule.source] }
        : { vendorId: null, label: otherLabel ?? '미확인', code: other ?? null, basis: other ? 'part' : 'none' },
      'estimated',
      name.evidence,
      rule || otherLabel
        ? `센서 이름 ${name.value} 의 앞부분 → ${rule ? rule.label : otherLabel} (명명 규칙 기반 추정)`
        : `센서 이름 ${name.value} 의 제조사를 판별하지 못했습니다.`,
    );
    const position = /front|selfie/i.test(f.hit.text) ? 'front' : /rear|back|\bwide|tele|\buw\b/i.test(f.hit.text) ? 'back' : undefined;
    sensors.push({ name, vendor, position });
  }

  const countHit = allHits(scans, (s) => s.cameraCount)[0];
  const n = countHit ? firstNumber(countHit.hit.groups[1]) : null;
  const count = countHit && n !== null ? fieldFrom(countHit, n, 'confirmed', '카메라 서비스가 보고한 장치 수 (여러 렌즈를 묶은 논리 카메라 포함)') : undefined;
  return { cameras, sensors, count };
}
