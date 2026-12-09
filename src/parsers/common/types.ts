/**
 * 분석 결과 공통 스키마 (v3). iPhone·Galaxy 파서가 모두 이 형태로 결과를 만들고,
 * 화면(타일·상세)과 요약 복사는 플랫폼을 몰라도 같은 코드로 그린다.
 */
import type { VendorId } from '../../data/vendors';

export type Platform = 'iphone' | 'galaxy';

export type IphoneSourceKind = 'ioDeviceTree' | 'ioService' | 'analytics' | 'batteryHealth' | 'batteryPlist' | 'sysctl' | 'disks' | 'panic';
/** bugreport: bugreport-*.txt / dumpstate-*.txt / dumpState_*.log 본문, dumpstateBoard: dumpstate_board.txt */
export type GalaxySourceKind = 'bugreport' | 'dumpstateBoard';
export type SourceKind = IphoneSourceKind | GalaxySourceKind;

/** 값을 추출한 근거: 어느 파일의 몇 번째 줄인지와 그 원문 */
export interface Evidence {
  file: string;
  line: number | null;
  text: string;
  /** ioreg 노드 경로, plist 키 경로, dumpsys 섹션 등 부가 위치 정보 */
  context?: string;
}

/**
 * confirmed: 로그에 값이 그대로 적혀 있음
 * derived:   로그 값으로 계산/변환함 (예: 건강도, 바이트 → GB)
 * estimated: 접두 코드 매핑·명명 규칙 등 추정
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
  /** 매핑에 사용한 코드 (시리얼 접두사, JEDEC ID, PNP ID, 부품 번호 등) */
  code: string | null;
  /**
   * prefix: 시리얼 접두 코드표 · name: 로그에 적힌 제조사 이름 · jedec: JEDEC 제조사 ID
   * pnp: EDID PNP 제조사 코드 · part: 부품 번호 명명 규칙(KLU…, S5K… 등) · none: 매핑 실패
   */
  basis: 'prefix' | 'name' | 'jedec' | 'pnp' | 'part' | 'none';
  /** 매핑 출처 설명 */
  source?: string;
}

export type CameraRole = 'back-wide' | 'back-ultrawide' | 'back-tele' | 'back' | 'front' | 'front-ir' | 'other';

export interface CameraModule {
  role: CameraRole;
  roleLabel: string;
  /** ioreg 키 이름 또는 'camera 0' 같은 카메라 ID */
  key: string;
  /** iPhone: 모듈 시리얼 */
  serial?: Field<string>;
  vendor?: Field<VendorMatch>;
  /** Galaxy: 픽셀 배열 크기로 계산한 화소 수 (백만 단위) */
  megapixels?: Field<number>;
  /** Galaxy: 센서 이름 (S5KHP2, IMX854 등) — 로그에 있을 때만 */
  sensor?: Field<string>;
}

/**
 * Galaxy: 로그에 이름이 나온 이미지 센서. 어느 카메라 ID 에 달린 센서인지는 로그만으로 잇기 어려워
 * 모듈과 따로 목록으로 둔다. position 은 같은 줄의 rear/front 같은 단서가 있을 때만.
 */
export interface CameraSensor {
  name: Field<string>;
  vendor: Field<VendorMatch>;
  position?: 'back' | 'front';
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

/** AP(SoC) — 예: { vendorId: 'qualcomm', name: 'Snapdragon 8 Elite', code: 'SM8750' } */
export interface SocInfo {
  vendorId: VendorId | null;
  name: string;
  code: string | null;
}

export interface DeviceSection {
  /** iPhone17,2 · SM-S948N */
  identifier?: Field<string>;
  marketingName?: Field<string>;
  /** iPhone 보드 코드(D94AP) · Galaxy 기기 코드명(ro.product.device) */
  hardwareModel?: Field<string>;
  osVersion?: Field<string>;
  osBuild?: Field<string>;
  /** Galaxy One UI 버전 */
  uiVersion?: Field<string>;
  securityPatch?: Field<string>;
  serial?: Field<string>;
  capacityBytes?: Field<number>;
}

export type PartRole = 'single' | 'main' | 'cover' | 'secondary';

export interface DisplayUnit {
  role: PartRole;
  roleLabel: string;
  /** iPhone raw-panel-serial-number */
  panelSerial?: Field<string>;
  /** Galaxy 패널 이름·ID (lcd_type, panel_name, SurfaceFlinger displayName 등) */
  panelId?: Field<string>;
  vendor?: Field<VendorMatch>;
  /** '1440×3120' */
  resolution?: Field<string>;
  /** 최대 주사율 (Hz) */
  refreshRate?: Field<number>;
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
  /** 'UFS 4.0' 등 규격 */
  standard?: Field<string>;
}

/**
 * nominal-design: NominalChargeCapacity ÷ DesignCapacity (iPhone)
 * asoc: Samsung mSavedBatteryAsoc (Galaxy)
 * state-of-health: Android Health HAL batteryStateOfHealth
 */
export type HealthMethod = 'nominal-design' | 'asoc' | 'state-of-health';

export interface BatteryUnit {
  role: PartRole;
  roleLabel: string;
  serial?: Field<string>;
  vendor?: Field<VendorMatch>;
  cycleCount?: Field<number>;
  designCapacity?: Field<number>;
  nominalChargeCapacity?: Field<number>;
  rawMaxCapacity?: Field<number>;
  maximumFcc?: Field<number>;
  /** iOS 설정 화면의 '최대 용량' */
  maximumCapacityPercent?: Field<number>;
  /** 배터리 수명/건강도 (%) — 계산 방식은 healthMethod */
  healthPercent?: Field<number>;
  healthMethod?: HealthMethod;
  /** Galaxy mSavedBatteryUsage 원문 값 */
  usageRaw?: Field<number>;
  /** 기록된 최고 온도 (°C) */
  maxTemperature?: Field<number>;
  /** 기록된 최저 온도 (°C) — iPhone LifetimeData */
  minTemperature?: Field<number>;
  /** 누적 가동 시간 (시간) — iPhone LifetimeData TotalOperatingTime */
  operatingHours?: Field<number>;
  /** 기록된 최대 충전 전류 (mA) */
  maxChargeCurrent?: Field<number>;
  /** 기록된 최대 팩 전압 (mV) */
  maxPackVoltage?: Field<number>;
  /** YYYY-MM-DD */
  firstUseDate?: Field<string>;
  manufactureDate?: Field<string>;
}

/** 모뎀 · Wi-Fi/BT 같은 통신 칩 */
export interface ChipInfo {
  vendorId: VendorId | null;
  /** 'Apple C1X', 'Qualcomm Snapdragon X71', 'Broadcom' */
  name: string;
  /** 판별에 쓴 원문 코드 (ioreg 클래스 이름, 드라이버 이름, 칩 코드 등) */
  code: string | null;
}

export interface CpuCores {
  total: number;
  /** '2P + 4E', '1 + 3 + 6' 같은 구성 (모르면 null) */
  layout: string | null;
}

/** 타일 5: AP · 통신 칩 */
export interface SocSection {
  ap?: Field<SocInfo>;
  /** 'TSMC N3P' 같은 제조 공정 (사양표 기준) */
  process?: Field<string>;
  cores?: Field<CpuCores>;
  modem?: Field<ChipInfo>;
  /** 베이스밴드 펌웨어 버전 원문 (Galaxy gsm.version.baseband) */
  baseband?: Field<string>;
  wireless?: Field<ChipInfo>;
}

export type MiscKey = 'uwb' | 'nfc' | 'biometric' | 'haptics' | 'audio' | 'usb';

/** 로그에 흔적이 있는 기타 하드웨어 — 없다고 해서 부품이 없다는 뜻은 아니다 */
export interface MiscHardware {
  key: MiscKey;
  label: string;
  /** 무엇으로 인식했는지 ('AppleStockholm 노드', 'dumpsys nfc · mState=on' 등) */
  detail: Field<string>;
  /** 칩 이름 등으로 제조사를 알 수 있을 때만 */
  vendor?: Field<VendorMatch>;
}

export interface PanicSummary {
  count: number;
  /** 가장 최근 패닉 시각 (로그 원문 시각 문자열) */
  latest: string | null;
  /** 원인 한 줄 (길이 제한·주소 생략) */
  reason: string | null;
  files: string[];
}

/** 타일 6: 기기 진단 · 기타 하드웨어 */
export interface SystemSection {
  /** 패닉 기록. 기록을 확인할 수 없는 입력(개별 파일 등)이면 undefined */
  panics?: Field<PanicSummary>;
  /** Galaxy ro.boot.bootreason 등 */
  bootReason?: Field<string>;
  /** Galaxy Knox 보증 비트 ('0x0' · '0x1') */
  warrantyBit?: Field<string>;
  /** Galaxy ro.boot.verifiedbootstate (green · orange …) */
  verifiedBoot?: Field<string>;
  /** iPhone region-info (KH/A) · Galaxy CSC 판매 코드 (KOO) */
  region?: Field<{ code: string; label: string | null }>;
  /** iPhone target-type 보드 코드명 (D94) */
  boardCode?: Field<string>;
  /** Galaxy 하드웨어 리비전 (ro.revision) */
  revision?: Field<string>;
  misc: MiscHardware[];
}

export interface HardwareReport {
  schemaVersion: 3;
  platform: Platform;
  generatedAt: string;
  demo: boolean;
  inputLabel: string;
  device: DeviceSection;
  /** 화면이 둘인 기기(폴더블·iPhone Duo)는 2개 */
  displays: DisplayUnit[];
  memory: MemorySection;
  storage: StorageSection;
  batteries: BatteryUnit[];
  cameras: CameraModule[];
  cameraSensors: CameraSensor[];
  /** Galaxy: 카메라 서비스가 보고한 카메라 장치 수 (논리 카메라 포함) */
  cameraCount?: Field<number>;
  soc: SocSection;
  system: SystemSection;
  /** 모델 표 기준으로 기대하는 부품 수 (듀얼 부품 기기 판별) */
  expected: { displays: number; batteries: number };
  sources: SourceFileInfo[];
  warnings: string[];
  /** 마스킹 대상 원문 값 (시리얼 등) */
  sensitiveValues: string[];
}
