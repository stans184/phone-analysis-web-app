import { describe, expect, it } from 'vitest';
import { demoInputFiles } from '../fixtures/demoFiles';
import { analyzeFiles } from '../worker/pipeline';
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
});
