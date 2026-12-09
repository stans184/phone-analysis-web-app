import type { VendorId } from '../data/vendors';

export type SourceKind =
  | 'ioDeviceTree'
  | 'ioService'
  | 'analytics'
  | 'batteryHealth'
  | 'batteryPlist'
  | 'sysctl'
  | 'disks';

/** 값을 추출한 근거: 어느 파일의 몇 번째 줄인지와 그 원문 */
export interface Evidence {
  file: string;
  line: number | null;
  text: string;
  /** ioreg 노드 경로, plist 키 경로 등 부가 위치 정보 */
  context?: string;
}

/**
 * confirmed: 로그에 값이 그대로 적혀 있음
 * derived:   로그 값으로 계산/변환함 (예: 건강도, 바이트 → GB)
 * estimated: 접두 코드 매핑 등 추정
 */
export type Confidence = 'confirmed' | 'derived' | 'estimated';

export interface Alternate {
  value: string;
  evidence: Evidence[];
}

export interface Field<T> {
  value: T;
  confidence: Confidence;
  evidence: Evidence[];
  /** 다른 소스에서 다른 값이 나온 경우 */
  alternates?: Alternate[];
  note?: string;
}

export interface VendorMatch {
  vendorId: VendorId | null;
  /** 화면 표시용 이름 (예: "Samsung Display"). 미확인이면 로그 원문 또는 '미확인' */
  label: string;
  /** 매핑에 사용한 코드 (시리얼 접두사, JEDEC ID 등) */
  code: string | null;
  basis: 'prefix' | 'name' | 'jedec' | 'none';
  /** 매핑 출처 설명 */
  source?: string;
}

export type CameraRole = 'back-wide' | 'back-ultrawide' | 'back-tele' | 'front' | 'front-ir' | 'other';

export interface CameraModule {
  role: CameraRole;
  roleLabel: string;
  key: string;
  serial: Field<string>;
  vendor: Field<VendorMatch>;
}

export interface SourceFileInfo {
  path: string;
  kind: SourceKind;
  size: number;
  lines: number;
  hits: number;
  status: 'parsed' | 'partial' | 'error' | 'ignored';
  message?: string;
}

export interface DeviceSection {
  identifier?: Field<string>;
  marketingName?: Field<string>;
  hardwareModel?: Field<string>;
  osVersion?: Field<string>;
  osBuild?: Field<string>;
  serial?: Field<string>;
  capacityBytes?: Field<number>;
}

export interface DisplaySection {
  panelSerial?: Field<string>;
  vendor?: Field<VendorMatch>;
}

export interface MemorySection {
  vendor?: Field<VendorMatch>;
  sizeBytes?: Field<number>;
  type?: Field<string>;
}

export interface StorageSection {
  vendor?: Field<VendorMatch>;
  model?: Field<string>;
  capacityBytes?: Field<number>;
  firmware?: Field<string>;
  serial?: Field<string>;
  controller?: Field<string>;
  /** nand-marketing-name (예: itlc_3d_g4_2p_256) */
  nandName?: Field<string>;
  /** 셀당 비트 수 → TLC/QLC 표기 */
  cellType?: Field<string>;
}

export interface BatterySection {
  serial?: Field<string>;
  vendor?: Field<VendorMatch>;
  cycleCount?: Field<number>;
  designCapacity?: Field<number>;
  nominalChargeCapacity?: Field<number>;
  rawMaxCapacity?: Field<number>;
  maximumFcc?: Field<number>;
  maximumCapacityPercent?: Field<number>;
  /** NominalChargeCapacity / DesignCapacity × 100 */
  healthPercent?: Field<number>;
}

export interface HardwareReport {
  generatedAt: string;
  demo: boolean;
  inputLabel: string;
  device: DeviceSection;
  display: DisplaySection;
  memory: MemorySection;
  storage: StorageSection;
  battery: BatterySection;
  cameras: CameraModule[];
  sources: SourceFileInfo[];
  warnings: string[];
  /** 마스킹 대상 원문 값 (시리얼 등) */
  sensitiveValues: string[];
}
