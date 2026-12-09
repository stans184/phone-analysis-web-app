import { describe, expect, it } from 'vitest';
import { demoInputFiles } from '../fixtures/demoFiles';
import { galaxyDemoInputFiles, GALAXY_DEMO_LABEL } from '../fixtures/galaxyDemoFiles';
import { analyzeFiles, analyzeGalaxyFiles } from '../worker/pipeline';
import { createMasker, maskSerial, MASK_CHAR } from './mask';
import { buildSummaryText } from './summary';

describe('maskSerial', () => {
  it('앞 3자리(제조사 코드)와 뒤 2자리만 남긴다', () => {
    expect(maskSerial('F5D4281Q7XK1M9QAJ')).toBe(`F5D${MASK_CHAR.repeat(10)}AJ`);
    expect(maskSerial('ABCDEF')).toBe(`ABC${MASK_CHAR}EF`);
    expect(maskSerial('ABCDE')).toBe(MASK_CHAR.repeat(5));
  });
});

describe('createMasker', () => {
  const masker = createMasker(['G9N4283A1QZ2PLK1C', 'DN84281RGHT1Q4A1H'], true);

  it('근거 원문 줄 안의 시리얼을 가린다', () => {
    const line = '"raw-panel-serial-number" = <"G9N4283A1QZ2PLK1C+PROD">';
    expect(masker.text(line)).not.toContain('G9N4283A1QZ2PLK1C');
    expect(masker.text(line)).toContain('G9N');
  });

  it('hex 로 인코딩된 시리얼도 가린다 (대소문자 모두)', () => {
    const hex = '444e38343238315247485431513441314800';
    expect(masker.text(`"BackCameraModuleSerialNum" = <${hex}>`)).not.toContain('5247485431513441');
    expect(masker.text(hex.toUpperCase())).not.toContain('5247485431513441');
  });

  it('목록에 없어도 15자리 숫자(IMEI 형태)는 가린다', () => {
    expect(masker.text('imei=356938035643809, ts=20261201090012')).toBe(`imei=356${MASK_CHAR.repeat(10)}09, ts=20261201090012`);
    expect(masker.text('id 1234567890123456')).toBe('id 1234567890123456');
  });

  it('비활성화하면 원문 그대로', () => {
    const off = createMasker(['G9N4283A1QZ2PLK1C'], false);
    expect(off.text('G9N4283A1QZ2PLK1C')).toBe('G9N4283A1QZ2PLK1C');
  });
});

describe('buildSummaryText', () => {
  it('핵심 결과를 담고, 시리얼 원문은 하나도 포함하지 않는다', async () => {
    const report = await analyzeFiles(demoInputFiles(), '데모', () => undefined, { demo: true });
    const text = buildSummaryText(report);
    expect(text).toContain('iPhone 16 Pro Max');
    expect(text).toContain('건강도 87.3%');
    expect(text).toContain('Samsung Display (추정, 코드 G9N)');
    expect(text).toContain('SK hynix');
    expect(text).toContain('Kioxia');
    expect(text).toContain('256GB');
    expect(text).toContain('8GB');
    expect(text).toContain('데모(가상) 데이터');
    for (const secret of report.sensitiveValues) expect(text).not.toContain(secret);
  });

  it('Galaxy: ASOC · 추정 사이클 · 화면 2개 · AP 를 담는다', async () => {
    const report = await analyzeGalaxyFiles(galaxyDemoInputFiles(), GALAXY_DEMO_LABEL, () => undefined, { demo: true });
    const text = buildSummaryText(report);
    expect(text).toContain('[Galaxy 하드웨어 분석 요약]');
    expect(text).toContain('Galaxy Z Fold8 Ultra');
    expect(text).toContain('Android 16 · One UI 8.5');
    expect(text).toContain('배터리 수명(ASOC) 94%');
    expect(text).toContain('충전 사이클 214회(추정, 사용량 ÷ 100)');
    expect(text).toContain('[메인 (안쪽)] Samsung Display');
    expect(text).toContain('[커버 (바깥)] Samsung Display');
    expect(text).toContain('Snapdragon 8 Elite Gen 5');
    expect(text).toContain('Kioxia');
    expect(text).toContain('후면 3 · 전면 2');
    for (const secret of report.sensitiveValues) expect(text).not.toContain(secret);
  });
});
