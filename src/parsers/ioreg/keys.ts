/**
 * ioreg 키 별칭 테이블. iOS 버전·기종마다 키 이름이 조금씩 달라
 * 한 항목에 여러 후보 키를 둔다. 스캐너는 여기 등록된 키가 있는 줄만 보관한다.
 */
export const IOREG_KEYS = {
  modelId: ['model', 'compatible', 'product-type', 'ProductType'],
  productName: ['product-name', 'product-description', 'marketing-name'],
  targetType: ['target-type'],
  platformSerial: ['IOPlatformSerialNumber', 'serial-number'],
  panelSerial: ['raw-panel-serial-number', 'panel-serial-number', 'PanelSerialNumber', 'panel-serial', 'DisplayPanelSerialNumber'],
  dramVendor: ['dram-vendor', 'dram-vendor-name', 'dram-manufacturer', 'DRAMVendor'],
  dramVendorId: ['dram-vendor-id', 'dram-manufacturer-id'],
  dramSize: ['dram-size', 'dram-capacity', 'dram-size-bytes'],
  dramType: ['dram-type', 'dram-mem-type'],
  nandVendor: ['nand-vendor', 'NAND Vendor', 'nand-manufacturer', 'Vendor Name', 'vendor-name', 'VendorName'],
  nandModel: ['Model Number', 'ModelNumber', 'Product Name', 'nand-model'],
  nandFirmware: ['Firmware Revision', 'FirmwareRevision'],
  nandSerial: ['Serial Number', 'SerialNumber'],
  /** {"vendor-name"="Toshiba   ","chip-id"="S5E","nand-marketing-name"=...,"capacity"=...} */
  nandCharacteristics: ['Device Characteristics', 'Controller Characteristics'],
  storageSize: ['Size', 'Capacity', 'nand-capacity'],
  batterySerial: ['Serial', 'BatterySerialNumber'],
  batteryManufacturer: ['Manufacturer', 'BatteryManufacturer'],
  batteryMetrics: [
    'CycleCount',
    'DesignCapacity',
    'NominalChargeCapacity',
    'AppleRawMaxCapacity',
    'MaximumFCC',
    'MaximumCapacityPercent',
  ],
  batteryData: ['BatteryData'],
} as const;

/** 카메라 모듈 시리얼 키: Front/Back(Tele|SuperWide|...)CameraModuleSerialNum(String) 등 */
export const CAMERA_SERIAL_KEY = /Camera\w*Module\w*Serial|CameraModuleSerialNum|ModuleSerialNumString/i;

const ALL_KEYS = new Set<string>(Object.values(IOREG_KEYS).flat());

/** 스캐너가 보관할 키인지 (두 ioreg 파일 공용) */
export function isInterestingIoregKey(key: string): boolean {
  return ALL_KEYS.has(key) || CAMERA_SERIAL_KEY.test(key) || /^dram-/i.test(key) || /panel-?serial/i.test(key);
}

export function keyIn(key: string, list: readonly string[]): boolean {
  return list.includes(key);
}
