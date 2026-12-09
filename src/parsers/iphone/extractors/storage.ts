import { VENDORS, vendorFromName } from '../../../data/vendors';
import { IOREG_KEYS, keyIn } from '../ioreg/keys';
import type { IoregHit } from '../ioreg/scanner';
import { ioToIdentifier, ioToNumber, ioToString, parseIOValue } from '../ioreg/valueParser';
import { excerptAround } from '../metrics';
import { bestCapacity, type DisksResult } from '../supplementary/disks';
import type { Field, StorageSection, VendorMatch } from '../../common/types';
import { chooseField, hitEvidence, hitsOf, makeField, type IoregSource } from './common';

/** NAND / NVMe / 블록 저장 장치 노드인지 (USB 등 다른 장치의 "Serial Number" 를 거르기 위함) */
const STORAGE_CONTEXT = /ANS\d|NVMe|BlockStorage|IOMedia|NAND|AppleEmbedded|Storage/i;
const isStorageHit = (h: IoregHit) => STORAGE_CONTEXT.test(h.className ?? '') || STORAGE_CONTEXT.test(h.nodePath);

const CELL_TYPE: Record<number, string> = { 1: 'SLC', 2: 'MLC', 3: 'TLC', 4: 'QLC' };

export function extractStorage(ioreg: IoregSource[], disks: DisksResult | null): StorageSection {
  const vendorCandidates: Field<VendorMatch>[] = [];
  const controllerCandidates: Field<string>[] = [];

  const addVendor = (text: string, evidence: Field<string>['evidence']) => {
    const id = vendorFromName(text);
    if (id === 'apple') {
      controllerCandidates.push(makeField(text, 'confirmed', evidence));
      return;
    }
    vendorCandidates.push(
      makeField<VendorMatch>(
        { vendorId: id, label: id ? VENDORS[id].name : text, code: text, basis: 'name' },
        'confirmed',
        evidence,
        id ? `로그의 NAND 제조사 문자열 "${text}"` : `로그의 제조사 문자열 "${text}" 를 매핑하지 못했습니다.`,
      ),
    );
  };

  for (const { source, hit } of hitsOf(ioreg, (h) => keyIn(h.key, IOREG_KEYS.nandVendor))) {
    // 'Vendor Name' 같은 일반 키는 저장 장치 노드에서만 인정. 'nand-vendor' 는 어디서든 인정.
    if (!/nand/i.test(hit.key) && !isStorageHit(hit)) continue;
    const text = ioToString(parseIOValue(hit.raw))?.trim();
    if (text) addVendor(text, [hitEvidence(source.file, hit)]);
  }

  const modelCandidates: Field<string>[] = [];
  const firmwareCandidates: Field<string>[] = [];
  const serialCandidates: Field<string>[] = [];
  const sizeCandidates: Field<number>[] = [];
  const nandNameCandidates: Field<string>[] = [];
  const cellCandidates: Field<string>[] = [];

  for (const { source, hit } of hitsOf(ioreg, isStorageHit)) {
    const value = parseIOValue(hit.raw);
    const ev = [hitEvidence(source.file, hit)];
    if (keyIn(hit.key, IOREG_KEYS.nandModel)) {
      const s = ioToIdentifier(value);
      if (s) modelCandidates.push(makeField(s, 'confirmed', ev));
    } else if (keyIn(hit.key, IOREG_KEYS.nandFirmware)) {
      const s = ioToIdentifier(value);
      if (s) firmwareCandidates.push(makeField(s, 'confirmed', ev));
    } else if (keyIn(hit.key, IOREG_KEYS.nandSerial)) {
      const s = ioToIdentifier(value);
      if (s) serialCandidates.push(makeField(s, 'confirmed', ev));
    } else if (keyIn(hit.key, IOREG_KEYS.storageSize)) {
      const n = ioToNumber(value);
      if (n && n > 1e9) sizeCandidates.push(makeField(n, 'confirmed', ev));
    } else if (keyIn(hit.key, IOREG_KEYS.nandCharacteristics) && value.kind === 'dict') {
      const sub = (k: string) => [hitEvidence(source.file, hit, excerptAround(`"${hit.key}" = ${hit.raw}`, `"${k}"`))];
      const product = ioToIdentifier(value.entries['Product Name']);
      if (product) modelCandidates.push(makeField(product, 'confirmed', sub('Product Name')));
      const vendor = ioToString(value.entries['Vendor Name'])?.trim();
      if (vendor) addVendor(vendor, sub('Vendor Name'));
      // Controller Characteristics 의 vendor-name 이 NAND 칩 제조사 ("Toshiba        " 처럼 공백 패딩)
      const nandVendor = ioToString(value.entries['vendor-name'])?.trim();
      if (nandVendor) addVendor(nandVendor, sub('vendor-name'));
      const nandName = ioToString(value.entries['nand-marketing-name'])?.trim();
      if (nandName) nandNameCandidates.push(makeField(nandName, 'confirmed', sub('nand-marketing-name')));
      const bits = ioToNumber(value.entries['default-bits-per-cell'] ?? value.entries['cell-type']);
      if (bits && CELL_TYPE[bits]) cellCandidates.push(makeField(`${CELL_TYPE[bits]} (${bits}비트/셀)`, 'derived', sub('default-bits-per-cell')));
      const capacity = ioToNumber(value.entries['capacity']);
      if (capacity && capacity > 1e9) sizeCandidates.push(makeField(capacity, 'confirmed', sub('capacity')));
    }
  }

  // 같은 디스크의 여러 파티션 중 가장 큰 것이 전체 용량.
  sizeCandidates.sort((a, b) => b.value - a.value);
  const disk = bestCapacity(disks);
  if (disk) sizeCandidates.push(makeField(disk.bytes, 'derived', [disk.evidence], 'disks.txt 의 용량 표기에서 추정'));

  return {
    vendor: chooseField(vendorCandidates),
    controller: chooseField(controllerCandidates),
    model: chooseField(modelCandidates),
    firmware: chooseField(firmwareCandidates),
    serial: chooseField(serialCandidates),
    nandName: chooseField(nandNameCandidates),
    cellType: chooseField(cellCandidates),
    // 가장 큰 ioreg 값 하나 + disks.txt 추정값 (파티션별 작은 값은 대안으로 늘어놓지 않는다)
    capacityBytes: chooseField(sizeCandidates.slice(0, 1).concat(sizeCandidates.slice(1).filter((c) => c.confidence === 'derived'))),
  };
}
