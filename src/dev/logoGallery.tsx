/** 개발 서버 전용 로고 갤러리 (/dev/logos.html). 프로덕션 빌드 입력에는 포함되지 않는다. */
import { createRoot } from 'react-dom/client';
import { VENDOR_IDS, VENDORS } from '../data/vendors';
import { VendorLogo } from '../components/VendorLogo';
import '../index.css';

function Panel({ dark }: { dark: boolean }) {
  return (
    <section className={`${dark ? 'dark' : 'light'} flex-1`}>
      <div className="min-h-dvh bg-bg p-6 text-ink">
        <h1 className="mono mb-4 text-xs tracking-[0.2em] text-muted uppercase">{dark ? 'dark' : 'light'}</h1>
        <ul className="grid gap-3">
          {VENDOR_IDS.map((id) => (
            <li key={id} className="part-card flex items-center gap-4 p-4">
              <span className="mono w-28 text-[11px] text-muted">{id}</span>
              <VendorLogo vendorId={id} size="lg" />
              <VendorLogo vendorId={id} size="sm" />
              <span className="text-xs text-ink-2">{VENDORS[id].name}</span>
            </li>
          ))}
          <li className="part-card flex items-center gap-4 p-4">
            <span className="mono w-28 text-[11px] text-muted">fallback</span>
            <VendorLogo vendorId={null} label="Dynapack" code="DP" size="lg" />
            <VendorLogo vendorId={null} label="미확인" code="DN8" size="lg" />
          </li>
        </ul>
      </div>
    </section>
  );
}

createRoot(document.getElementById('root')!).render(
  <div className="flex flex-col md:flex-row">
    <Panel dark={false} />
    <Panel dark />
  </div>,
);
