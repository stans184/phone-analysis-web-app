import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VENDOR_IDS } from '../data/vendors';
import { VendorLogo } from './VendorLogo';

describe('VendorLogo', () => {
  it.each(VENDOR_IDS)('%s: 로컬 인라인 SVG 로만 그린다', (id) => {
    const html = renderToStaticMarkup(<VendorLogo vendorId={id} />);
    expect(html).toMatch(/^<svg[^>]+role="img"/);
    expect(html).toContain(`data-vendor="${id}"`);
    // 외부 리소스 참조 금지 (이미지·폰트·링크)
    expect(html).not.toMatch(/https?:|href=|<image|url\(/i);
    // 다크/라이트 대응: 고정 검정/흰 글자 대신 currentColor 또는 테마 변수 사용
    expect(html).toMatch(/currentColor|var\(--brand\)/);
  });

  it('지원 목록에 없으면 모노그램 배지와 원문 코드로 폴백한다', () => {
    const html = renderToStaticMarkup(<VendorLogo vendorId={null} label="Dynapack" code="DP" />);
    expect(html).toContain('data-vendor="unknown"');
    expect(html).toContain('>DY<');
    expect(html).toContain('>DP<');
    expect(html).toContain('aria-label="Dynapack (로고 없음)"');
  });

  it('미확인은 물음표 배지', () => {
    const html = renderToStaticMarkup(<VendorLogo vendorId={null} label="미확인" code="DN8" />);
    expect(html).toContain('>?<');
    expect(html).toContain('aria-label="제조사 미확인"');
  });
});
