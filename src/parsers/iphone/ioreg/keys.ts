/**
 * ioreg 키 별칭 테이블. iOS 버전·기종마다 키 이름이 조금씩 달라
 * 한 항목에 여러 후보 키를 둔다. 스캐너는 여기 등록된 키가 있는 줄만 보관한다.
 */
export const IOREG_KEYS = {
  modelId: ['model', 'compatible', 'product-type', 'ProductType'],
  productName: ['product-name', 'product-description', 'marketing-name'],
  targetType: ['target-type'],
  regionInfo: ['region-info'],
  /** AP 칩 코드 (compatible 의 'arm-io,t8140' 외에 platform-name · chip-id 로도 나온다) */
  platformName: ['platform-name'],
  chipId: ['chip-id', 'chip-revision'],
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
  /** AppleSmartBattery 누적 이력 (딕셔너리, 또는 각 키가 따로 나오는 경우) */
  batteryLifetime: ['LifetimeData', 'TotalOperatingTime', 'MaximumTemperature', 'MinimumTemperature', 'MaximumChargeCurrent', 'MaximumPackVoltage'],
} as const;

/** 속성 키 길이 상한: 실제 키는 수십 자. 이보다 긴 키는 비정상 입력으로 보고 버린다 (정규식 비용 제한). */
export const MAX_KEY_LENGTH = 160;

/** 카메라 모듈 시리얼 키: Front/Back(Tele|Telephoto|SuperWide|...)CameraModuleSerialNum(String) 등. 수량자는 길이를 제한한다. */
export const CAMERA_SERIAL_KEY = /Camera[A-Za-z]{0,24}Module[A-Za-z]{0,24}Serial|CameraModuleSerialNum|ModuleSerialNumString/i;

/**
 * 노드 이름·클래스로 판별하는 부품 (속성 값이 아니라 노드 존재로 인식):
 * UWB · NFC · Face ID · 햅틱 · 오디오 앰프 · USB-C · Wi-Fi/BT · 베이스밴드.
 * 빠른 거르기용 — 실제 분류는 extractors/system.ts 가 한다.
 */
export const NODE_HINT = /rose|stockholm|nfc|pearl|haptic|taptic|vibrator|cirrus|cs35l|cs42l|accessory|typec|hpm|wlan|bluetooth|baseband|applen1/i;
export const MAX_NODE_NAME = 200;

const ALL_KEYS = new Set<string>(Object.values(IOREG_KEYS).flat());

/** 스캐너가 보관할 키인지 (두 ioreg 파일 공용) */
export function isInterestingIoregKey(key: string): boolean {
  if (key.length > MAX_KEY_LENGTH) return false;
  return ALL_KEYS.has(key) || CAMERA_SERIAL_KEY.test(key) || /^dram-/i.test(key) || /panel-?serial/i.test(key);
}

/** 보관할 노드인지 (이름 + 클래스) */
export function isInterestingIoregNode(name: string, className: string): boolean {
  if (name.length > MAX_NODE_NAME) return false;
  return NODE_HINT.test(name) || NODE_HINT.test(className);
}

export function keyIn(key: string, list: readonly string[]): boolean {
  return list.includes(key);
}
