/**
 * 보안 회귀 테스트 (v3 감사 항목).
 * - ReDoS: 64KB 적대적 한 줄을 각 정규식·파서에 넣어도 50ms 안에 끝나야 한다
 * - 압축 폭탄: 해제 총량 · 항목 상한 · ZIP 선언 크기 초과
 * - plist: 참조 폭탄 · 길이 필드 위조 · __proto__ 키
 * - XSS: 로그에서 온 문자열은 React 가 글자로만 그린다 (HTML 로 해석되지 않음)
 * - 개인정보: MAC/BSSID 는 마스킹 토글과 상관없이 OUI 만 남긴다
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { byteLimit, CappedSink, LimitError, MAX_ZIP_BODY_BYTES } from './archive/limits';
import { streamTar } from './archive/tarStream';
import { openZipEntry, readZipDirectory } from './archive/zip';
import { SystemDetail } from './components/detail/SystemDetail';
import { SocDetail } from './components/detail/SocDetail';
import { Tile } from './components/result/Tile';
import { GALAXY_FIXTURES } from './fixtures/galaxyDemoFiles';
import { createMasker } from './lib/mask';
import { buildTiles } from './lib/tiles';
import { scrubNetworkIds } from './parsers/common/privacy';
import type { HardwareReport } from './parsers/common/types';
import { buildGalaxyReport } from './parsers/galaxy/report';
import { parseDdrVendor, scanGalaxyText, splitKeyValue, WIFI_CHIP } from './parsers/galaxy/scanner';
import { scanAnalyticsText } from './parsers/iphone/analytics';
import { CAMERA_SERIAL_KEY, NODE_HINT } from './parsers/iphone/ioreg/keys';
import { scanIoregText } from './parsers/iphone/ioreg/scanner';
import { parseIOValue } from './parsers/iphone/ioreg/valueParser';
import { scanMetricText } from './parsers/iphone/metrics';
import { parseBinaryPlist, parseXmlPlist, PlistError } from './parsers/iphone/supplementary/plist';
import { buildTar } from './test-utils/tarBuilder';
import { buildZip } from './test-utils/zipBuilder';

const KB64 = 64 * 1024;
const BUDGET_MS = 50;

/** 세 번 재서 가장 빠른 값 (GC·JIT 잡음 제거) */
function fastest(run: () => unknown): number {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const t = performance.now();
    run();
    best = Math.min(best, performance.now() - t);
  }
  return best;
}

const blobOf = (bytes: Uint8Array) => new Blob([bytes as BlobPart]);
const fill = (unit: string, bytes = KB64) => unit.repeat(Math.ceil(bytes / unit.length)).slice(0, bytes);

describe('ReDoS: 64KB 적대적 입력 한 줄 < 50ms', () => {
  const cases: [string, string, (line: string) => unknown][] = [
    ['Galaxy key: value (splitKeyValue)', fill('a'), splitKeyValue],
    ['Galaxy key: value — 공백 뒤 구분자 없음', `ab${fill(' ')}x`, splitKeyValue],
    ['Galaxy DDR 제조사 줄 (parseDdrVendor)', fill('ddr '), parseDdrVendor],
    ['Galaxy DDR — vendor 반복', fill('lpddr_vendor '), parseDdrVendor],
    ['Galaxy DDR — 값 꼬리 반복', `ddr vendor: ${fill('a.')}`, parseDdrVendor],
    ['Galaxy Wi-Fi 드라이버 이름', fill('bcm4'), (l) => WIFI_CHIP.exec(l)],
    ['iPhone 지표 텍스트 (key: 숫자)', fill('a_'), scanMetricText],
    ['iPhone 지표 — 따옴표 키 반복', fill('"aa":'), scanMetricText],
    ['iPhone 카메라 시리얼 키', fill('CameraModule'), (l) => CAMERA_SERIAL_KEY.exec(l)],
    ['iPhone ioreg 노드 힌트', fill('ros'), (l) => NODE_HINT.exec(l)],
    ['MAC 주소 마스킹', fill('00:'), scrubNetworkIds],
    ['IOKit 값 파서 — 닫히지 않은 괄호', `<${fill('"a",')}`, parseIOValue],
    ['IOKit 값 파서 — 깊은 사전', fill('{"a"='), parseIOValue],
  ];
  for (const [name, line, run] of cases) {
    it(name, () => {
      expect(fastest(() => run(line))).toBeLessThan(BUDGET_MS);
    });
  }

  it('Galaxy 스캐너 전체: 커널 로그 섹션의 적대적 줄 (패널 · DDR · 패닉 · Wi-Fi)', () => {
    const lines = [fill('lcd_type '), `lcd_type: ${fill('A')}!`, `panel_name ${fill(' 0x00')}`, fill('ddr vendor '), fill('Kernel panic '), fill('cnss2 ssid ')];
    const text = `------ KERNEL LOG (dmesg) ------\n${lines.join('\n')}\n------ 0.1s was the duration of 'KERNEL LOG (dmesg)' ------\n`;
    expect(fastest(() => scanGalaxyText(text, 'x.txt'))).toBeLessThan(BUDGET_MS * lines.length);
  });

  it('iPhone ioreg 스캐너 전체: 깊은 트리 접두 · 긴 키', () => {
    const text = [`${fill('| ')}+-o x`, `  | "${fill('a')}" = 1`, `  | "Camera${fill('Module')}Serial" = "x"`].join('\n');
    expect(fastest(() => scanIoregText(text, () => true, () => true))).toBeLessThan(BUDGET_MS * 3);
  });

  it('Analytics: 거대한 os_version 문자열', () => {
    const text = `{"bug_type":"211","os_version":"${fill('1.')}"}\n`;
    expect(fastest(() => scanAnalyticsText('Analytics-x.ips.ca.synced', text))).toBeLessThan(BUDGET_MS);
  });

  it('XML plist: 닫히지 않은 태그 · 처리 명령 · 주석이 1MB 반복돼도 선형 시간', () => {
    const MB = 1024 * 1024;
    for (const unit of ['<a', '<?', '<!--', '<key>', '</']) {
      const text = fill(unit, MB);
      const ms = fastest(() => {
        try {
          parseXmlPlist(text);
        } catch (e) {
          if (!(e instanceof PlistError)) throw e;
        }
      });
      expect(ms, unit).toBeLessThan(200);
    }
  });
});

describe('압축 폭탄 · 크기 상한', () => {
  it('CappedSink: 상한까지만 넘기고 넘치면 한 번만 알린다', () => {
    const got: number[] = [];
    let cut = 0;
    const sink = new CappedSink({ write: (c) => got.push(c.byteLength), close: () => undefined }, 10, () => cut++);
    for (let i = 0; i < 4; i++) sink.write(new Uint8Array(4));
    sink.close();
    expect(got.reduce((a, b) => a + b, 0)).toBe(10);
    expect(cut).toBe(1);
  });

  it('byteLimit: 상한을 넘는 스트림은 LimitError 로 끝난다', async () => {
    const stream = new Blob([new Uint8Array(3000)]).stream().pipeThrough(byteLimit(1000, () => '압축 폭탄 의심'));
    await expect(new Response(stream).arrayBuffer()).rejects.toBeInstanceOf(LimitError);
  });

  it('TAR: 해제 총량이 maxTotalBytes 를 넘으면 "압축 폭탄" 오류', async () => {
    const tar = buildTar([{ path: 'sysdiagnose/big.bin', data: new Uint8Array(64 * 1024) }]);
    const run = streamTar(blobOf(tar).stream(), { route: () => null, maxTotalBytes: 16 * 1024 });
    await expect(run).rejects.toThrow(/압축 폭탄/);
  });

  it('ZIP: 선언 크기보다 많이 풀리는 항목은 중단 (크기를 속인 폭탄)', async () => {
    const real = 'A'.repeat(200_000);
    const { bytes } = buildZip([{ name: 'bugreport-x.txt', data: real, declaredSize: 1000 }]);
    const blob = blobOf(bytes);
    const [entry] = await readZipDirectory(blob);
    expect(entry.uncompressedSize).toBe(1000);
    const stream = await openZipEntry(blob, entry);
    await expect(new Response(stream).arrayBuffer()).rejects.toThrow(/압축 폭탄/);
  });

  it('ZIP: 선언 크기 자체가 상한을 넘으면 읽기 전에 거절', async () => {
    const { bytes } = buildZip([{ name: 'bugreport-x.txt', data: 'x', declaredSize: 0xfffffff0 }]);
    const blob = blobOf(bytes);
    const [entry] = await readZipDirectory(blob);
    expect(entry.uncompressedSize).toBeGreaterThan(MAX_ZIP_BODY_BYTES);
    await expect(openZipEntry(blob, entry)).rejects.toBeInstanceOf(LimitError);
  });
});

/** 바이너리 plist 조립 (refSize 2 · offsetSize 4) */
function bplist(objects: Uint8Array[], top = 0): Uint8Array {
  const header = new TextEncoder().encode('bplist00');
  const offsets: number[] = [];
  let pos = header.length;
  for (const o of objects) {
    offsets.push(pos);
    pos += o.length;
  }
  const tableOffset = pos;
  const out = new Uint8Array(pos + objects.length * 4 + 32);
  out.set(header, 0);
  let p = header.length;
  for (const o of objects) {
    out.set(o, p);
    p += o.length;
  }
  const view = new DataView(out.buffer);
  offsets.forEach((o, i) => view.setUint32(tableOffset + i * 4, o));
  const trailer = out.length - 32;
  out[trailer + 6] = 4;
  out[trailer + 7] = 2;
  view.setBigUint64(trailer + 8, BigInt(objects.length));
  view.setBigUint64(trailer + 16, BigInt(top));
  view.setBigUint64(trailer + 24, BigInt(tableOffset));
  return out;
}

/** 같은 객체를 n 번 참조하는 배열 */
function arrayOf(ref: number, n: number): Uint8Array {
  const out = new Uint8Array(4 + n * 2);
  out.set([0xaf, 0x11, n >> 8, n & 0xff]);
  for (let i = 0; i < n; i++) out.set([ref >> 8, ref & 0xff], 4 + i * 2);
  return out;
}

describe('plist 방어', () => {
  it('참조 폭탄(1000³ 객체)은 상한에서 빠르게 거절', () => {
    const bomb = bplist([arrayOf(1, 1000), arrayOf(2, 1000), arrayOf(3, 1000), new Uint8Array([0x10, 0x01])]);
    const t = performance.now();
    expect(() => parseBinaryPlist(bomb)).toThrow(PlistError);
    expect(performance.now() - t).toBeLessThan(2000);
  });

  it('길이 필드가 파일 크기를 넘으면 거절 (거대한 문자열 할당 방지)', () => {
    const lying = bplist([new Uint8Array([0x5f, 0x12, 0x7f, 0xff, 0xff, 0xff])]);
    expect(() => parseBinaryPlist(lying)).toThrow(/길이 필드/);
  });

  it('__proto__ 키는 자기 속성으로만 남고 프로토타입을 바꾸지 않는다', () => {
    const xml = '<plist><dict><key>__proto__</key><dict><key>polluted</key><true/></dict><key>ok</key><integer>1</integer></dict></plist>';
    const { root } = parseXmlPlist(xml);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(root, '__proto__')).toBe(true);
    const io = parseIOValue('{"__proto__"={"polluted"=1},"ok"=2}');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(io.kind === 'dict' && Object.prototype.hasOwnProperty.call(io.entries, '__proto__')).toBe(true);
  });
});

describe('XSS: 로그 문자열은 글자로만 그린다', () => {
  const PAYLOAD = '<img src=x onerror=alert(1)><script>alert(2)</script>';

  function hostileReport(): HardwareReport {
    const text = GALAXY_FIXTURES.fold8Ultra.text
      .replace('[ro.csc.sales_code]: [KOO]', `[ro.csc.sales_code]: [${PAYLOAD}]`)
      .replace('[ro.boot.bootreason]: [reboot,userrequested]', `[ro.boot.bootreason]: [${PAYLOAD}]`)
      .replace(
        "------ 0.198s was the duration of 'KERNEL LOG (dmesg)' ------",
        `<0>[ 1.0] Kernel panic - not syncing: ${PAYLOAD}\n------ 0.198s was the duration of 'KERNEL LOG (dmesg)' ------`,
      );
    return buildGalaxyReport({ inputLabel: PAYLOAD, scans: [scanGalaxyText(text, 'bugreport-x.txt')], sources: [], warnings: [] } as unknown as Parameters<
      typeof buildGalaxyReport
    >[0]);
  }

  it('진단 상세 · AP 상세 · 타일에 태그가 생기지 않는다', () => {
    const report = hostileReport();
    expect(report.system.panics?.value.reason).toContain('<img');
    const html = [
      renderToStaticMarkup(<SystemDetail report={report} />),
      renderToStaticMarkup(<SocDetail report={report} />),
      ...buildTiles(report).map((t) => renderToStaticMarkup(<Tile tile={t} selected={false} mode="sheet" onSelect={() => undefined} />)),
    ].join('\n');
    expect(html).not.toMatch(/<img|<script/i);
    expect(html).toContain('&lt;img');
  });
});

describe('개인정보: MAC · BSSID', () => {
  it('OUI(앞 3바이트)만 남기고, 마스킹을 꺼도 가린다', () => {
    expect(scrubNetworkIds('bssid 12:34:56:78:9a:bc dev 01-23-45-67-89-ab')).toBe('bssid 12:34:56:••:••:•• dev 01-23-45-••-••-••');
    expect(createMasker([], false).text('mac=aa:bb:cc:dd:ee:ff')).toBe('mac=aa:bb:cc:••:••:••');
    expect(createMasker([], true).text('mac=aa:bb:cc:dd:ee:ff')).toBe('mac=aa:bb:cc:••:••:••');
  });

  it('Galaxy 근거 줄에 저장되기 전에 이미 가려진다', () => {
    const text = GALAXY_FIXTURES.fold8Ultra.text.replace('chip wcn7880 (FastConnect, DEMO)', 'chip wcn7880 mac 02:00:5e:10:20:30');
    const scan = scanGalaxyText(text, 'x.txt');
    expect(scan.wifiChips.map((h) => h.text).join('\n')).toContain('02:00:5e:••:••:••');
  });
});
