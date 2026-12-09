/**
 * Galaxy 타일 5 (AP · 통신 칩) · 타일 6 (기기 진단 · 기타 하드웨어).
 * getprop · 커널 로그 · dumpsys 서비스 머리말에서 찾은 값만 쓰고, 사양표 값은 '추정' 으로 구분한다.
 */
import { samsungCscLabel } from '../../data/regions';
import { SOC_MODELS, socKey } from '../../data/socModels';
import type { VendorId } from '../../data/vendors';
import { chooseField, makeField } from '../common/field';
import { cleanPanicReason, miscChipVendor, MISC_LABEL, MISC_ORDER } from '../common/misc';
import type { ChipInfo, CpuCores, Field, MiscHardware, PanicSummary, SocSection, SystemSection } from '../common/types';
import { fieldFrom, propHits, type Found } from './common';
import { socFromScans } from './device';
import { hitEvidence, type GalaxyScan, type Hit } from './scanner';

const SPEC_NOTE = 'AP 사양표 기준 값입니다 (로그에 직접 적힌 값이 아님).';

function modemFromBaseband(raw: string, socModem: string | undefined): ChipInfo | null {
  const v = raw.trim();
  if (/^(sdx|mdm|msm|sdm|apq|qcom)/i.test(v)) {
    return { vendorId: 'qualcomm', name: `Qualcomm ${socModem ?? '모뎀'}${/^(msm|sdm|qcom)/i.test(v) ? ' (AP 내장)' : ''}`, code: v };
  }
  if (/shannon|exynos|^s5\d{3}/i.test(v)) return { vendorId: 'exynos', name: 'Samsung Exynos Modem (Shannon)', code: v };
  if (/^mt\d|mediatek/i.test(v)) return { vendorId: 'mediatek', name: 'MediaTek 모뎀', code: v };
  return null;
}

interface WifiVendor {
  vendorId: VendorId | null;
  name: string;
  /** 칩 번호가 드러난 이름이 드라이버 이름보다 구체적이다 */
  specific: boolean;
}

export function wifiVendorOf(token: string): WifiVendor | null {
  const t = token.toLowerCase();
  if (/^bcm4\d{3}$/.test(t)) return { vendorId: 'broadcom', name: `Broadcom ${token.toUpperCase()}`, specific: true };
  if (t === 'bcmdhd' || t === 'dhd_linux') return { vendorId: 'broadcom', name: 'Broadcom', specific: false };
  if (/^(qca6\d{3}|wcn\d{4})$/.test(t)) return { vendorId: 'qualcomm', name: `Qualcomm FastConnect (${token.toUpperCase()})`, specific: true };
  if (/^(qca_cld\d?|cnss2?|icnss2?)$/.test(t)) return { vendorId: 'qualcomm', name: 'Qualcomm FastConnect', specific: false };
  if (/^(scsc_wlan|scsc|slsi_wlan|wlbt)$/.test(t)) return { vendorId: 'samsung', name: 'Samsung S.LSI', specific: false };
  if (/^(mtk_wlan|wlan_drv_gen4m)$/.test(t)) return { vendorId: 'mediatek', name: 'MediaTek', specific: false };
  return null;
}

function wirelessFromScans(scans: GalaxyScan[]): Field<ChipInfo> | undefined {
  const found: { scan: GalaxyScan; hit: Hit; vendor: WifiVendor }[] = [];
  for (const scan of scans) {
    for (const hit of scan.wifiChips) {
      const vendor = wifiVendorOf(hit.groups[1] ?? '');
      if (vendor) found.push({ scan, hit, vendor });
    }
  }
  if (!found.length) return undefined;
  found.sort((a, b) => Number(b.vendor.specific) - Number(a.vendor.specific));
  const best = found[0];
  const same = found.filter((f) => f.vendor.vendorId === best.vendor.vendorId).slice(0, 3);
  return makeField<ChipInfo>(
    { vendorId: best.vendor.vendorId, name: best.vendor.name, code: best.hit.groups[1] ?? null },
    'estimated',
    same.map((f) => hitEvidence(f.scan.file, f.hit)),
    `커널 로그의 Wi-Fi 드라이버 이름 ${best.hit.groups[1]} 으로 판별한 추정값입니다.`,
  );
}

export function extractGalaxySoc(scans: GalaxyScan[]): SocSection {
  const ap = socFromScans(scans);
  const key = ap?.value.code ? (socKey(ap.value.code) ?? ap.value.code) : null;
  const model = key ? SOC_MODELS[key] : undefined;
  const evidence = ap?.evidence.slice(0, 1) ?? [];

  const process = model?.process ? makeField(model.process, 'estimated', evidence, SPEC_NOTE) : undefined;
  const cores = model?.cores ? makeField<CpuCores>({ ...model.cores }, 'estimated', evidence, `${model.name} 제조사 사양 기준 코어 구성입니다.`) : undefined;

  const baseband = chooseField(
    propHits(scans, ['gsm.version.baseband']).map((f) => {
      const first = f.value.split(',')[0].trim();
      return fieldFrom(f, first, 'confirmed', '모뎀(베이스밴드) 펌웨어 버전');
    }),
  );

  const modemCandidates: Field<ChipInfo>[] = [];
  for (const f of propHits(scans, ['ro.boot.baseband', 'ro.baseband'])) {
    const chip = modemFromBaseband(f.value, model?.modem);
    if (chip) modemCandidates.push(fieldFrom(f, chip, 'estimated', `${f.key} = ${f.value} 와 AP 사양표로 판별한 추정값입니다.`));
  }
  if (!modemCandidates.length && model?.modem && ap) {
    modemCandidates.push(makeField<ChipInfo>({ vendorId: model.vendorId, name: `${model.modem} (AP 내장)`, code: key }, 'estimated', evidence, SPEC_NOTE));
  }

  return { ap, process, cores, modem: chooseField(modemCandidates), baseband, wireless: wirelessFromScans(scans) };
}

function warrantyField(scans: GalaxyScan[]): Field<string> | undefined {
  const found = propHits(scans, ['ro.boot.warranty_bit', 'ro.warranty_bit'])[0];
  if (!found) return undefined;
  const raw = found.value.trim();
  const value = raw === '0' || raw === '0x0' ? '0x0' : raw === '1' || raw === '0x1' ? '0x1' : raw;
  return fieldFrom(
    found,
    value,
    'confirmed',
    value === '0x0'
      ? 'Knox 보증 비트 0x0 — 비공식 펌웨어를 설치한 기록이 없습니다.'
      : value === '0x1'
        ? 'Knox 보증 비트 0x1 — 비공식 펌웨어·루팅 기록이 남아 있습니다 (한 번 바뀌면 되돌릴 수 없음).'
        : `알 수 없는 값 ${raw}`,
  );
}

function panicField(scans: GalaxyScan[]): Field<PanicSummary> | undefined {
  const withKernel = scans.filter((s) => s.sections.has('kernel'));
  if (!withKernel.length) return undefined;
  const count = withKernel.reduce((n, s) => n + s.panicCount, 0);
  const hits: Found[] = withKernel.flatMap((scan) => scan.panics.map((hit) => ({ scan, hit })));
  const first = hits[0];
  let reason: string | null = null;
  if (first) {
    const at = first.hit.text.indexOf(first.hit.groups[0] ?? '');
    reason = cleanPanicReason(at >= 0 ? first.hit.text.slice(at) : first.hit.text);
  }
  const evidence = hits.length ? hits.slice(0, 4).map((f) => hitEvidence(f.scan.file, f.hit)) : [];
  return makeField<PanicSummary>(
    { count, latest: null, reason, files: [...new Set(hits.map((f) => f.scan.file))] },
    'confirmed',
    evidence,
    count
      ? `커널 로그(LAST KMSG 포함)에서 패닉 흔적 줄 ${count}개를 찾았습니다.`
      : 'bugreport 에 포함된 커널 로그에서 패닉 흔적을 찾지 못했습니다 (로그 보관 기간 밖의 기록은 알 수 없음).',
  );
}

const BIOMETRIC_TYPE: Record<string, string> = {
  ultrasonic: '초음파식 지문',
  optical: '광학식 지문',
  capacitive: '정전식 지문',
  'side-fingerprint': '측면 지문',
  sidefingerprint: '측면 지문',
  'in-display': '디스플레이 내장 지문',
  indisplay: '디스플레이 내장 지문',
};

function miscDetail(key: MiscHardware['key'], detail: Hit | undefined, service: string | null, chip: string | undefined): string {
  const g = detail?.groups ?? [];
  if (key === 'nfc' && g[1]) return chip ? `NFC 상태 ${g[1]} · 칩 ${chip.toUpperCase()}` : `NFC 상태 ${g[1]}`;
  if (chip) return `${key === 'audio' ? '앰프 칩' : '칩'} ${chip.toUpperCase()}`;
  if (!service) return '커널 로그에 드라이버 기록';
  if (key === 'usb' && (g[1] || g[2])) return g[1] ? `USB 포트 ${g[1]} 인식` : `지원 모드 ${g[2]}`;
  if (key === 'biometric' && g[1]) return BIOMETRIC_TYPE[g[1].toLowerCase()] ?? `${g[1]} 지문`;
  return `dumpsys ${service} 서비스 응답`;
}

function miscFromScans(scans: GalaxyScan[]): MiscHardware[] {
  const out: MiscHardware[] = [];
  for (const key of MISC_ORDER) {
    const owner = scans.find((s) => s.misc.has(key));
    const trace = owner?.misc.get(key);
    if (!owner || !trace) continue;
    const chip = trace.chip?.groups[1];
    const service = trace.header === trace.chip ? null : (trace.header.groups[1] ?? key);
    const evidence = [trace.header, trace.detail, trace.chip === trace.header ? undefined : trace.chip]
      .filter((h): h is Hit => !!h)
      .map((h) => hitEvidence(owner.file, h));
    const vendor = chip ? miscChipVendor(chip) : null;
    out.push({
      key,
      label: MISC_LABEL[key],
      detail: makeField(miscDetail(key, trace.detail, service, chip), 'confirmed', evidence),
      vendor:
        vendor && trace.chip
          ? makeField(vendor, 'derived', [hitEvidence(owner.file, trace.chip)], `커널 로그의 칩 이름 ${chip} → ${vendor.label} (${vendor.source})`)
          : undefined,
    });
  }
  return out;
}

export function extractGalaxySystem(scans: GalaxyScan[]): SystemSection {
  const csc = propHits(scans, ['ro.csc.sales_code', 'persist.omc.sales_code'])[0];
  const region = csc
    ? fieldFrom(csc, { code: csc.value.toUpperCase(), label: samsungCscLabel(csc.value) }, 'confirmed', samsungCscLabel(csc.value) ? 'CSC 판매 코드 → 지역·통신사 (펌웨어 배포 표기 기준)' : 'CSC 코드표에 없는 코드입니다.')
    : undefined;
  return {
    panics: panicField(scans),
    bootReason: chooseField(propHits(scans, ['ro.boot.bootreason', 'sys.boot.reason']).map((f) => fieldFrom(f, f.value))),
    warrantyBit: warrantyField(scans),
    verifiedBoot: chooseField(propHits(scans, ['ro.boot.verifiedbootstate']).map((f) => fieldFrom(f, f.value))),
    region,
    boardCode: chooseField(propHits(scans, ['ro.product.board']).map((f) => fieldFrom(f, f.value))),
    revision: chooseField(propHits(scans, ['ro.revision', 'ro.boot.revision', 'ro.boot.hw_rev']).map((f) => fieldFrom(f, f.value))),
    misc: miscFromScans(scans),
  };
}
