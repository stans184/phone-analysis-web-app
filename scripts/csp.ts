/**
 * 프로덕션 빌드에만 주입되는 Content-Security-Policy.
 * vite.config.ts(주입)와 scripts/verify-dist.ts(검증)가 같은 문자열을 공유한다.
 */
export const PROD_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; worker-src 'self' blob:; connect-src 'self';";
