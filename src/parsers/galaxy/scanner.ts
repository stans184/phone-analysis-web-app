/**
 * Galaxy bugreport / dumpstate 텍스트를 한 줄씩 읽는 스캐너.
 *
 * bugreport 에는 계정·위치·메시지 알림 같은 개인 정보가 대량으로 들어 있다.
 * 이 스캐너는 섹션 머리말로 현재 위치만 추적하고, 하드웨어 판별에 쓰는 줄만 골라 보관한다.
 * 그 밖의 줄은 읽는 즉시 버린다 (메모리에 남기지 않음).
 */
import type { Evidence } from '../common/types';

export type Section =
  | 'header'
  | 'getprop'
  | 'kernel'
  | 'logcat'
  | 'meminfo'
  | 'battery'
  | 'batterystats'
  | 'health'
  | 'surfaceflinger'
  | 'display'
  | 'camera'
  | 'dumpsysMeminfo'
  | 'diskstats'
  | 'hardware'
  | 'other';

export interface Hit {
  line: number;
  text: string;
  section: Section;
  /** 정규식 캡처 그룹 (0번은 전체 일치) */
  groups: string[];
}

export interface CameraDraft {
  id: string;
  line: number;
  facing?: { value: 'back' | 'front' | 'external'; hit: Hit };
  pixelArray?: { width: number; height: number; hit: Hit };
  pixelArrayMax?: { width: number; height: number; hit: Hit };
  focalLengths?: number[];
  logical: boolean;
}

export interface GalaxyScan {
  file: string;
  lines: number;
  /** 지나간 섹션 종류 (경고 판단용) */
  sections: Set<Section>;
  /** getprop 값 (관심 키만) */
  props: Map<string, Hit>;
  /** 파일 머리의 Build: / Build fingerprint: 등 */
  headerBuild?: Hit;
  /** dumpsys battery 의 key: value (관심 키만) */
  battery: Map<string, Hit>;
  /** Health HAL·batterystats 등에서 찾은 값 */
  healthCycleCount?: Hit;
  healthDesignUah?: Hit;
  healthStateOfHealth?: Hit;
  healthFirstUse?: Hit;
  healthManufactured?: Hit;
  statsCapacity?: Hit;
  memTotal?: Hit;
  dumpsysTotalRam?: Hit;
  dataTotal?: Hit;
  scsi: Hit[];
  blocks: Hit[];
  ufsStandard: Hit[];
  ddrVendor: Hit[];
  ddrType: Hit[];
  sfDisplays: Hit[];
  displayDevices: Hit[];
  panels: Hit[];
  cameras: CameraDraft[];
  cameraCount?: Hit;
  sensors: Hit[];
}

const EVIDENCE_MAX = 320;
const MAX_PER_LIST = 24;

export function clip(text: string, around?: number): string {
  const t = text.trim();
  if (t.length <= EVIDENCE_MAX) return t;
  if (around === undefined || around < EVIDENCE_MAX / 2) return `${t.slice(0, EVIDENCE_MAX)}…`;
  const start = Math.max(0, around - EVIDENCE_MAX / 2);
  return `…${t.slice(start, start + EVIDENCE_MAX)}…`;
}

export function hitEvidence(file: string, hit: Hit, context?: string): Evidence {
  return { file, line: hit.line, text: hit.text, context: context ?? SECTION_LABEL[hit.section] };
}

export const SECTION_LABEL: Record<Section, string> = {
  header: 'bugreport 머리말',
  getprop: 'SYSTEM PROPERTIES (getprop)',
  kernel: 'KERNEL LOG',
  logcat: 'SYSTEM LOG (logcat)',
  meminfo: '/proc/meminfo',
  battery: 'dumpsys battery',
  batterystats: 'dumpsys batterystats',
  health: 'Health HAL',
  surfaceflinger: 'dumpsys SurfaceFlinger',
  display: 'dumpsys display',
  camera: 'dumpsys media.camera',
  dumpsysMeminfo: 'dumpsys meminfo',
  diskstats: 'dumpsys diskstats',
  hardware: '하드웨어 정보',
  other: '기타',
};

/* ---------- 섹션 판별 ---------- */

const SECTION_HEADER = /^------ (.+?) ------\s*$/;
const DURATION = /^[\d.]+s was the duration of/;
const SERVICE_HEADER = /^DUMP OF SERVICE (?:CRITICAL |HIGH |NORMAL )?([^\s:]+):\s*$/;

function sectionFromTitle(title: string): Section {
  if (/SYSTEM PROPERTIES|\bgetprop\b/i.test(title)) return 'getprop';
  if (/KERNEL LOG|dmesg|KMSG/i.test(title)) return 'kernel';
  if (/SYSTEM LOG|logcat/i.test(title)) return /EVENT|RADIO|STATS/i.test(title) ? 'other' : 'logcat';
  if (/\/proc\/meminfo|MEMORY INFO/i.test(title)) return 'meminfo';
  if (/\bLCD\b|PANEL|UFS|STORAGE INFO|DRAM|DDR|CAMERA|SENSOR INFO|\/sys\/class\/(lcd|camera|scsi)|HW ?INFO|HARDWARE/i.test(title)) return 'hardware';
  return 'other';
}

function sectionFromService(name: string): Section {
  if (name === 'battery') return 'battery';
  if (name === 'batterystats') return 'batterystats';
  if (/health|batteryproperties/i.test(name)) return 'health';
  if (name === 'SurfaceFlinger') return 'surfaceflinger';
  if (name === 'display') return 'display';
  if (name === 'media.camera') return 'camera';
  if (name === 'meminfo') return 'dumpsysMeminfo';
  if (name === 'diskstats') return 'diskstats';
  return 'other';
}

/* ---------- 줄 패턴 ---------- */

const PROP_LINE = /^\[([^\]]+)\]: \[(.*)\]\s*$/;
const PROP_WANTED =
  /^(ro\.product\.(model|vendor\.model|system\.model|odm\.model|device|vendor\.device|name|marketname|board|manufacturer|brand)|ro\.build\.(version\.(release|release_or_codename|sdk|oneui|sem_platform_int|security_patch)|PDA|display\.id|id|fingerprint|characteristics)|ro\.soc\.(manufacturer|model)|ro\.board\.platform|ro\.hardware(\.chipname)?|ro\.chipname|ro\.boot\.hardware(\.\w+)?|ro\.serialno|ro\.boot\.serialno|ro\.boot\.em\.model)$/;
const PROP_HARDWARE = /ddr|dram|ufs|lcd|panel|emmc|storage_?(size|type)/i;

const HEADER_BUILD = /^Build: (\S+)/;
const KV_LINE = /^\s*([A-Za-z][\w .()/-]{1,60}?)\s*[:=]\s+(.+?)\s*$/;
const BATTERY_KEY = /^mSaved|^mBattery(?!Level|Status|Present|Voltage|Temperature|Technology)|cycle|design|first|manufactur|^LLB|asoc|bsoh|soh/i;

const HEALTH_CYCLE = /\b(?:batteryCycleCount|[Cc]ycle[ _]?[Cc]ount)\s*[:=]\s*(-?\d+)/;
const HEALTH_DESIGN = /\bbatteryFullChargeDesignCapacityUah\s*[:=]\s*(-?\d+)/;
const HEALTH_SOH = /\bbatteryStateOfHealth\s*[:=]\s*(-?\d+)/;
const HEALTH_FIRST_USE = /\bbatteryFirstUsageSeconds\s*[:=]\s*(\d+)/;
const HEALTH_MANUFACTURED = /\bbatteryManufacturingDateSeconds\s*[:=]\s*(\d+)/;
const STATS_CAPACITY = /Estimated battery capacity:\s*([\d.]+)\s*mAh|^\s*Capacity:\s*(\d+),\s*Computed drain/;

const MEM_TOTAL = /^MemTotal:\s+(\d+)\s*kB/;
const TOTAL_RAM = /^\s*Total RAM:\s*([\d,]+)K/;
const DATA_TOTAL = /^Data-Free:\s*(\d+)K\s*\/\s*(\d+)K total/;

const SCSI = /\bscsi \d+:\d+:\d+:(\d+):\s+Direct-Access\s+(\S+)\s+(\S+)\s+(\S{1,8})\s+PQ:/;
const BLOCKS = /\[(sd[a-z]+)\] (\d+) (\d+)-byte logical blocks/;
const UFS_STANDARD = /\bUFS\s?([234]\.[01])\b/i;
const DDR_VENDOR = /\b(?:lp)?(?:ddr|dram)\w*[\s_-]*(?:vendor|manufacturer|mfr|maker)(?:[\s_-]?id)?\s*[:=]\s*\[?\s*([A-Za-z0-9][\w .-]*?)\s*\]?\s*(?:[,;)]|$)/i;
const DDR_TYPE = /\bLPDDR\s?(\d[Xx]?)\b/;

const SF_DISPLAY = /Display (\d+) \(HWC display (\d+)\): port=(\d+) pnpId=(\w*) displayName="([^"]*)"/;
const DISPLAY_DEVICE = /DisplayDeviceInfo\{"([^"]*)": uniqueId="(local:\d+)", (\d+) x (\d+)/;
const PANEL = /\b(lcd_type|lcd_id|lcd type|panel_name|panel name|panel_id|panel id|window_type)\b\s*[:=]?\s*\[?\s*([A-Za-z0-9][A-Za-z0-9_.-]{2,}(?:\s0x[0-9a-fA-F]{2}){0,4})/i;

const CAMERA_COUNT = /^\s*Number of camera devices:\s*(\d+)/;
const CAMERA_DEVICE = /== Camera HAL device (\S+?) \([^)]*\) static information:? ==/;
const CAMERA_FACING_API1 = /^\s*Facing:\s*(Back|Front|External)/i;
const CAMERA_TAG = /^\s*(android\.[\w.]+|samsung\.android\.[\w.]+) \([0-9a-fA-F]+\): \w+\[\d+\]\s*(\[.*\])?\s*$/;
const CAMERA_VALUES = /^\s*\[(.*)\]\s*$/;
const SENSOR_QUICK = /S5K|IMX\d|OV\d|HI\d{3}|GC\d{4}/;
export const SENSOR_NAME = /\b(S5K[A-Z0-9]{3,6}|IMX\d{3}[A-Z]?|OV\d{2}[A-Z]\d{0,2}|HI\d{3}[A-Z]?|GC\d{4}[A-Z]?)\b/g;

export class GalaxyScanner {
  private section: Section = 'header';
  private pendingTag: { name: string; line: number; text: string } | null = null;
  private camera: CameraDraft | null = null;
  private readonly sensorSeen = new Set<string>();
  readonly scan: GalaxyScan;

  constructor(file: string) {
    this.scan = {
      file,
      lines: 0,
      sections: new Set(),
      props: new Map(),
      battery: new Map(),
      scsi: [],
      blocks: [],
      ufsStandard: [],
      ddrVendor: [],
      ddrType: [],
      sfDisplays: [],
      displayDevices: [],
      panels: [],
      cameras: [],
      sensors: [],
    };
  }

  /** dumpstate_board.txt 처럼 섹션 구분이 없는 파일은 전체를 하드웨어 정보로 본다. */
  static board(file: string): GalaxyScanner {
    const s = new GalaxyScanner(file);
    s.enter('hardware');
    return s;
  }

  private hit(lineNo: number, line: string, m: RegExpExecArray): Hit {
    return { line: lineNo, text: clip(line, m.index), section: this.section, groups: [...m] };
  }

  private add(list: Hit[], hit: Hit) {
    if (list.length < MAX_PER_LIST && !list.some((h) => h.text === hit.text)) list.push(hit);
  }

  push(line: string, lineNo: number): void {
    this.scan.lines = lineNo;
    const first = line.charCodeAt(0);

    // 섹션 머리말: '------ TITLE (cmd) ------' 또는 'DUMP OF SERVICE name:'
    if (first === 45 /* - */ && line.startsWith('------')) {
      const header = SECTION_HEADER.exec(line);
      if (header) {
        this.closeCamera();
        this.enter(DURATION.test(header[1]) ? 'other' : sectionFromTitle(header[1]));
        return;
      }
      // '--------- 0.01s was the duration of dumpsys x' — dumpsys 서비스 하나가 끝남.
      // (긴 대시 구분선은 서비스 출력 안에도 나오므로 섹션 경계로 쓰지 않는다)
      if (line.startsWith('--------- ') && line.includes('was the duration of')) {
        this.closeCamera();
        if (this.isDumpsysSection()) this.enter('other');
        return;
      }
    }
    if (first === 68 /* D */ && line.startsWith('DUMP OF SERVICE ')) {
      const service = SERVICE_HEADER.exec(line);
      if (service) {
        this.closeCamera();
        this.enter(sectionFromService(service[1]));
        return;
      }
    }

    switch (this.section) {
      case 'header': {
        const m = HEADER_BUILD.exec(line);
        if (m && !this.scan.headerBuild) this.scan.headerBuild = this.hit(lineNo, line, m);
        return;
      }
      case 'getprop':
        this.onProp(line, lineNo);
        return;
      case 'battery':
        this.onBattery(line, lineNo);
        this.onHealth(line, lineNo);
        return;
      case 'health':
        this.onHealth(line, lineNo);
        return;
      case 'batterystats': {
        if (this.scan.statsCapacity) return;
        const m = STATS_CAPACITY.exec(line);
        if (m) this.scan.statsCapacity = this.hit(lineNo, line, m);
        return;
      }
      case 'meminfo': {
        const m = MEM_TOTAL.exec(line);
        if (m && !this.scan.memTotal) this.scan.memTotal = this.hit(lineNo, line, m);
        return;
      }
      case 'dumpsysMeminfo': {
        const m = TOTAL_RAM.exec(line);
        if (m && !this.scan.dumpsysTotalRam) this.scan.dumpsysTotalRam = this.hit(lineNo, line, m);
        return;
      }
      case 'diskstats': {
        const m = DATA_TOTAL.exec(line);
        if (m && !this.scan.dataTotal) this.scan.dataTotal = this.hit(lineNo, line, m);
        return;
      }
      case 'surfaceflinger': {
        if (line.indexOf('pnpId=') === -1) return;
        const m = SF_DISPLAY.exec(line);
        if (m) this.add(this.scan.sfDisplays, this.hit(lineNo, line, m));
        return;
      }
      case 'display': {
        if (line.indexOf('DisplayDeviceInfo{') === -1) return;
        const m = DISPLAY_DEVICE.exec(line);
        if (!m) return;
        // 긴 줄이라 근거 원문은 잘리므로, 지원 모드의 최대 주사율은 여기서 미리 계산해 둔다.
        let maxFps = 0;
        for (const f of line.matchAll(/(?:fps=|renderFrameRate )([\d.]+)/g)) maxFps = Math.max(maxFps, Number(f[1]));
        const hit = this.hit(lineNo, line, m);
        hit.groups.push(maxFps > 0 ? String(Math.round(maxFps)) : '');
        this.add(this.scan.displayDevices, hit);
        return;
      }
      case 'camera':
        this.onCamera(line, lineNo);
        this.onSensor(line, lineNo);
        return;
      case 'kernel':
      case 'hardware':
        this.onHardware(line, lineNo);
        this.onSensor(line, lineNo);
        return;
      case 'logcat':
        this.onSensor(line, lineNo);
        return;
      default:
        return;
    }
  }

  private enter(section: Section) {
    this.section = section;
    this.scan.sections.add(section);
  }

  private isDumpsysSection(): boolean {
    return !['header', 'getprop', 'kernel', 'logcat', 'meminfo', 'hardware'].includes(this.section);
  }

  private onProp(line: string, lineNo: number) {
    const m = PROP_LINE.exec(line);
    if (!m) return;
    const key = m[1];
    if (!PROP_WANTED.test(key) && !PROP_HARDWARE.test(key)) return;
    if (!this.scan.props.has(key)) this.scan.props.set(key, this.hit(lineNo, line, m));
    if (PROP_HARDWARE.test(key)) this.onHardware(`${key}: ${m[2]}`, lineNo, line);
  }

  private onBattery(line: string, lineNo: number) {
    const m = KV_LINE.exec(line);
    if (!m || !BATTERY_KEY.test(m[1])) return;
    const key = m[1].trim();
    if (!this.scan.battery.has(key) && this.scan.battery.size < 64) this.scan.battery.set(key, this.hit(lineNo, line, m));
  }

  private onHealth(line: string, lineNo: number) {
    if (line.indexOf('battery') === -1 && line.indexOf('ycle') === -1) return;
    const set = (key: 'healthCycleCount' | 'healthDesignUah' | 'healthStateOfHealth' | 'healthFirstUse' | 'healthManufactured', re: RegExp) => {
      if (this.scan[key]) return;
      const m = re.exec(line);
      if (m && Number(m[1]) >= 0) this.scan[key] = this.hit(lineNo, line, m);
    };
    set('healthCycleCount', HEALTH_CYCLE);
    set('healthDesignUah', HEALTH_DESIGN);
    set('healthStateOfHealth', HEALTH_SOH);
    set('healthFirstUse', HEALTH_FIRST_USE);
    set('healthManufactured', HEALTH_MANUFACTURED);
  }

  /** 커널 로그 · 하드웨어 섹션 · 하드웨어 관련 getprop 줄 */
  private onHardware(line: string, lineNo: number, original = line) {
    const keep = (list: Hit[], re: RegExp) => {
      const m = re.exec(line);
      if (m) this.add(list, { ...this.hit(lineNo, original, m), groups: [...m] });
      return !!m;
    };
    if (line.indexOf('Direct-Access') !== -1) keep(this.scan.scsi, SCSI);
    if (line.indexOf('logical blocks') !== -1) keep(this.scan.blocks, BLOCKS);
    if (/ufs/i.test(line)) keep(this.scan.ufsStandard, UFS_STANDARD);
    if (/ddr|dram/i.test(line)) {
      keep(this.scan.ddrVendor, DDR_VENDOR);
      keep(this.scan.ddrType, DDR_TYPE);
    }
    if (/lcd|panel|window_type/i.test(line)) keep(this.scan.panels, PANEL);
  }

  private onSensor(line: string, lineNo: number) {
    if (!SENSOR_QUICK.test(line)) return;
    SENSOR_NAME.lastIndex = 0;
    for (let m = SENSOR_NAME.exec(line); m; m = SENSOR_NAME.exec(line)) {
      const name = m[1].toUpperCase();
      if (this.sensorSeen.has(name) || this.scan.sensors.length >= MAX_PER_LIST) continue;
      this.sensorSeen.add(name);
      this.scan.sensors.push({ line: lineNo, text: clip(line, m.index), section: this.section, groups: [m[0], name] });
    }
  }

  private onCamera(line: string, lineNo: number) {
    const count = CAMERA_COUNT.exec(line);
    if (count && !this.scan.cameraCount) {
      this.scan.cameraCount = this.hit(lineNo, line, count);
      return;
    }
    const device = CAMERA_DEVICE.exec(line);
    if (device) {
      this.closeCamera();
      const id = device[1].split('/').pop() ?? device[1];
      this.camera = { id, line: lineNo, logical: false };
      return;
    }
    const cam = this.camera;
    if (!cam) return;

    const api1 = CAMERA_FACING_API1.exec(line);
    if (api1 && !cam.facing) {
      cam.facing = { value: api1[1].toLowerCase() as 'back' | 'front' | 'external', hit: this.hit(lineNo, line, api1) };
      return;
    }
    const tag = CAMERA_TAG.exec(line);
    if (tag) {
      this.pendingTag = null;
      if (tag[2]) this.onCameraValues(tag[1], tag[2].slice(1, -1), lineNo, line);
      else this.pendingTag = { name: tag[1], line: lineNo, text: line };
      return;
    }
    if (this.pendingTag) {
      const values = CAMERA_VALUES.exec(line);
      const pending = this.pendingTag;
      this.pendingTag = null;
      if (values) this.onCameraValues(pending.name, values[1], lineNo, `${pending.text.trim()} ${line.trim()}`);
    }
  }

  private onCameraValues(tag: string, values: string, lineNo: number, text: string) {
    const cam = this.camera;
    if (!cam) return;
    const tokens = values.trim().split(/\s+/);
    const hit: Hit = { line: lineNo, text: clip(text), section: 'camera', groups: [text, values] };
    switch (tag) {
      case 'android.lens.facing': {
        const t = tokens[0]?.toUpperCase();
        const value = t === 'BACK' || t === '1' ? 'back' : t === 'FRONT' || t === '0' ? 'front' : t === 'EXTERNAL' || t === '2' ? 'external' : null;
        if (value) cam.facing = { value, hit };
        return;
      }
      case 'android.sensor.info.pixelArraySize':
      case 'android.sensor.info.pixelArraySizeMaximumResolution': {
        const [w, h] = tokens.map(Number);
        if (!(w > 0 && h > 0)) return;
        if (tag.endsWith('MaximumResolution')) cam.pixelArrayMax = { width: w, height: h, hit };
        else cam.pixelArray = { width: w, height: h, hit };
        return;
      }
      case 'android.lens.info.availableFocalLengths':
        cam.focalLengths = tokens.map(Number).filter((n) => n > 0);
        return;
      case 'android.request.availableCapabilities':
        if (/LOGICAL_MULTI_CAMERA/.test(values) || tokens.includes('11')) cam.logical = true;
        return;
      case 'android.logicalMultiCamera.physicalIds':
        if (tokens.length > 0 && tokens[0] !== '') cam.logical = true;
        return;
      default:
        return;
    }
  }

  private closeCamera() {
    this.pendingTag = null;
    if (this.camera) {
      if (this.scan.cameras.length < 32 && !this.scan.cameras.some((c) => c.id === this.camera!.id)) this.scan.cameras.push(this.camera);
      this.camera = null;
    }
  }

  finish(): GalaxyScan {
    this.closeCamera();
    return this.scan;
  }
}

export function scanGalaxyText(text: string, file = 'bugreport.txt', board = false): GalaxyScan {
  const scanner = board ? GalaxyScanner.board(file) : new GalaxyScanner(file);
  let n = 0;
  for (const line of text.split('\n')) scanner.push(line.endsWith('\r') ? line.slice(0, -1) : line, ++n);
  return scanner.finish();
}
