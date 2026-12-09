import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { demoInputFiles } from '../fixtures/demoFiles';
import { GALAXY_DEMO_LABEL, GALAXY_FIXTURES, galaxyDemoInputFiles } from '../fixtures/galaxyDemoFiles';
import { buildZip } from '../test-utils/zipBuilder';
import { analyzeFiles, analyzeGalaxyFiles } from '../worker/pipeline';
import { detectRequest } from './detect';
import { buildHeader, buildTiles } from './tiles';

const file = (name: string, data: BlobPart) => ({ path: name, blob: new File([data], name.split('/').pop()!) });

describe('파일 자동 판별 (선택한 플랫폼과 무관)', () => {
  it('gzip · tar 는 iPhone 압축 파일 (이름이 달라도)', async () => {
    const d = await detectRequest([file('log.bin', gzipSync(Buffer.from('x')))]);
    expect(d).toMatchObject({ platform: 'iphone', kind: 'archive' });
  });

  it('ZIP 은 Galaxy bugreport (이름이 달라도)', async () => {
    const { bytes } = buildZip([{ name: 'a.txt', data: 'x' }]);
    const d = await detectRequest([file('download (3)', bytes as BlobPart)]);
    expect(d).toMatchObject({ platform: 'galaxy', kind: 'zip' });
  });

  it('dumpstate 머리말이 있는 텍스트는 이름이 달라도 Galaxy 본문', async () => {
    const d = await detectRequest([file('galaxy-log.txt', GALAXY_FIXTURES.s26Ultra.text)]);
    expect(d).toMatchObject({ platform: 'galaxy', kind: 'files' });
    if (d.kind === 'files') expect(d.files[0].kind).toBe('bugreport');
  });

  it('ioreg 이름은 iPhone 로그, 폴더 안 Galaxy 텍스트는 Galaxy', async () => {
    expect(await detectRequest([file('sysdiagnose_x/ioreg/IOService.txt', '+-o Root')])).toMatchObject({ platform: 'iphone', kind: 'files', label: 'IOService.txt' });
    const galaxy = await detectRequest([file('log/dumpState_SM-F976N.log', GALAXY_FIXTURES.fold8Ultra.text), file('log/dumpstate_board.txt', GALAXY_FIXTURES.board.text)]);
    expect(galaxy).toMatchObject({ platform: 'galaxy', kind: 'files' });
    if (galaxy.kind === 'files') expect(galaxy.files.map((f) => f.kind)).toEqual(['bugreport', 'dumpstateBoard']);
  });

  it('두 기기의 로그가 섞이면 mixed, 아무것도 없으면 empty', async () => {
    expect(await detectRequest([file('IOService.txt', 'x'), file('bugreport-a.txt', 'x')])).toMatchObject({ kind: 'mixed' });
    expect(await detectRequest([file('photo.jpg', 'x'), file('notes.md', 'x')])).toMatchObject({ kind: 'empty', scanned: 2 });
    expect(await detectRequest([])).toMatchObject({ kind: 'empty', scanned: 0 });
  });
});

describe('요약 타일 모델', () => {
  it('6개 타일을 명세 순서(디스플레이 · 배터리 · 메모리·스토리지 · 카메라 · AP·통신 · 진단·기타)로 만든다', async () => {
    const r = await analyzeFiles(demoInputFiles(), '데모', () => undefined, { demo: true });
    expect(buildTiles(r).map((t) => [t.key, t.code])).toEqual([
      ['display', 'P-01'],
      ['battery', 'P-02'],
      ['memory', 'P-03'],
      ['camera', 'P-04'],
      ['soc', 'P-05'],
      ['system', 'P-06'],
    ]);
  });

  it('Galaxy Z Fold8 Ultra: 화면 ×2 · ASOC · 최대 전류 · AP · Knox', async () => {
    const r = await analyzeGalaxyFiles(galaxyDemoInputFiles(), GALAXY_DEMO_LABEL, () => undefined, { demo: true });
    const tiles = Object.fromEntries(buildTiles(r).map((t) => [t.key, t]));
    expect(tiles.battery).toMatchObject({ value: '94%', meter: 94, heroLabel: '배터리 수명 (ASOC)', badge: { kind: 'status', label: '양호' } });
    expect(tiles.battery.sub).toBe('사이클 214회 (추정) · 최고 45.2°C');
    expect(tiles.battery.stats).toEqual([
      { label: '충전 사이클', value: '214회', estimated: true },
      { label: '최고 온도', value: '45.2°C' },
      { label: '최대 충전 전류', value: '4,512mA', estimated: false },
      { label: '설계 용량', value: '4,800mAh' },
    ]);
    expect(tiles.display).toMatchObject({ count: 2, value: 'Samsung Display', sub: '2184×1968 · 120Hz', badge: { kind: 'confidence', confidence: 'estimated' } });
    // 메모리 · 스토리지: 로고 2개 + 두 용량
    expect(tiles.memory).toMatchObject({ title: '메모리·스토리지', value: '16GB · 1TB', sub: 'LPDDR5X · UFS 4.0' });
    expect(tiles.memory.vendors.map((v) => v.vendorId)).toEqual(['micron', 'kioxia']);
    expect(tiles.camera).toMatchObject({ value: '후면 3 · 전면 2', sub: '최대 200MP · 센서 5종' });
    expect(tiles.camera.vendors.map((v) => v.vendorId)).toEqual(['samsung', 'sony', 'sk-hynix']);
    // AP · 통신: AP + 파운드리 + (모뎀은 AP 와 같은 회사라 한 번만)
    expect(tiles.soc).toMatchObject({ value: 'Snapdragon 8 Elite Gen 5', sub: 'TSMC N3P · 2 + 6 · 모뎀 Snapdragon X85' });
    expect(tiles.soc.vendors.map((v) => v.vendorId)).toEqual(['qualcomm', 'tsmc']);
    // 진단 · 기타: 패닉 0건 · Knox 0x0 → 정상
    expect(tiles.system).toMatchObject({ value: '패닉 0건', sub: 'Knox 0x0 · 한국 자급제 · 기타 HW 6종', badge: { kind: 'status', tone: 'good', label: '정상' } });
    expect(tiles.system.vendors.map((v) => v.vendorId)).toEqual(['nxp', 'cirrus']); // 둘 다 칩 번호(계산값)라 원래 순서
    expect(buildHeader(r)).toEqual({ title: 'Galaxy Z Fold8 Ultra', os: 'Android 16 · One UI 8.5', code: 'SM-F976N', capacity: '1TB' });
  });

  it('iPhone 데모: 계산 건강도 · 렌즈별 조립사(추정) · A18 Pro · 패닉 0건', async () => {
    const r = await analyzeFiles(demoInputFiles(), '데모', () => undefined, { demo: true });
    const tiles = Object.fromEntries(buildTiles(r).map((t) => [t.key, t]));
    expect(tiles.battery).toMatchObject({ value: '87.3%', heroLabel: '건강도 (계산값)' });
    expect(tiles.battery.stats?.map((s) => s.label)).toEqual(['충전 사이클', '최고 온도', 'iOS 표시', '최대 충전 전류']);
    expect(tiles.display.count).toBe(1);
    expect(tiles.display.vendors[0]).toMatchObject({ vendorId: 'samsung' });
    expect(tiles.memory).toMatchObject({ title: '메모리·스토리지', value: '8GB · 256GB' });
    expect(tiles.memory.vendors.map((v) => v.vendorId)).toEqual(['sk-hynix', 'kioxia']);
    expect(tiles.camera.vendors.map((v) => v.vendorId)).toEqual(['lg-innotek', 'cowell', 'foxconn']);
    expect(tiles.camera.badge).toEqual({ kind: 'confidence', confidence: 'estimated' });
    expect(tiles.camera.sub).toBe('제조사 확인 4/5');
    expect(tiles.soc).toMatchObject({ value: 'A18 Pro', sub: 'TSMC N3E · 2P + 4E · 모뎀 SDX71M' });
    expect(tiles.soc.vendors.map((v) => v.vendorId)).toEqual(['apple', 'tsmc', 'qualcomm']);
    expect(tiles.system).toMatchObject({ value: '패닉 0건', badge: { kind: 'status', tone: 'good' } });
    // 기기 제조사(Apple, UWB)는 빼고 근거가 강한 Cirrus(칩 번호) → NXP(추정) 순
    expect(tiles.system.vendors.map((v) => v.vendorId)).toEqual(['cirrus', 'nxp']);
    expect(buildHeader(r).os).toMatch(/^iOS /);
  });
});
